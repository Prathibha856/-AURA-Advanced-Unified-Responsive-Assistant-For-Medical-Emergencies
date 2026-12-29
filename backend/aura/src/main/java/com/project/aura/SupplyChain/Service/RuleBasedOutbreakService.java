package com.project.aura.SupplyChain.Service;

import com.project.aura.Entity.Hospital;
import com.project.aura.Exception.ResourceNotFoundException;
import com.project.aura.Repository.HospitalRepo;
import com.project.aura.SupplyChain.DTO.OutbreakReportRequestDTO;
import com.project.aura.SupplyChain.DTO.OutbreakReportResponseDTO;
import com.project.aura.SupplyChain.Entity.*;
import com.project.aura.SupplyChain.Repository.*;
import jakarta.transaction.Transactional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * RULE-BASED OUTBREAK DETECTION SERVICE
 *
 * Core rule:
 *   IF reportedCases >= aura.outbreak.threshold
 *   THEN outbreakDetected = true
 *        AND create SupplyAlerts for all receiving hospitals
 *
 * Receiving hospitals are resolved in this order:
 *   1. Primary:  sc_hospital_connections WHERE hospital_id = affectedHospital
 *   2. Fallback: Geographically nearest hospitals within aura.outbreak.proximity.km
 *               using the Haversine query already present in HospitalRepo.
 *               The affected hospital itself is excluded.
 *
 * Configuration (application.properties):
 *   aura.outbreak.threshold=50
 *   aura.outbreak.proximity.km=50
 *   aura.outbreak.proximity.max=10
 *
 * This service does NOT use ML, AI, or complex epidemiology.
 * It is intentionally rule-based for simplicity and demonstrability.
 */
@Service
public class RuleBasedOutbreakService {

    private static final Logger log = LoggerFactory.getLogger(RuleBasedOutbreakService.class);

    /** Configurable outbreak threshold. Default is 50. */
    @Value("${aura.outbreak.threshold:50}")
    private int outbreakThreshold;

    /**
     * Maximum proximity radius in kilometres used as a fallback when
     * no explicit hospital connections are configured for the affected hospital.
     * Default: 50 km.
     */
    @Value("${aura.outbreak.proximity.km:50}")
    private double proximityRadiusKm;

    /**
     * Maximum number of nearby hospitals returned by the proximity fallback.
     * Default: 10. The affected hospital itself is excluded after the query.
     */
    @Value("${aura.outbreak.proximity.max:10}")
    private int proximityMaxResults;

    private final HospitalRepo hospitalRepo;
    private final DiseaseRepository diseaseRepository;
    private final OutbreakReportRepository outbreakReportRepository;
    private final HospitalConnectionRepository hospitalConnectionRepository;
    private final SupplyAlertRepository supplyAlertRepository;

    public RuleBasedOutbreakService(
            HospitalRepo hospitalRepo,
            DiseaseRepository diseaseRepository,
            OutbreakReportRepository outbreakReportRepository,
            HospitalConnectionRepository hospitalConnectionRepository,
            SupplyAlertRepository supplyAlertRepository) {
        this.hospitalRepo = hospitalRepo;
        this.diseaseRepository = diseaseRepository;
        this.outbreakReportRepository = outbreakReportRepository;
        this.hospitalConnectionRepository = hospitalConnectionRepository;
        this.supplyAlertRepository = supplyAlertRepository;
    }

    /**
     * Processes an outbreak case report:
     * 1. Validates inputs
     * 2. Saves the OutbreakReport
     * 3. Applies the rule: reportedCases >= threshold → outbreak detected
     * 4. If outbreak: creates SupplyAlerts for eligible receiving hospitals
     *
     * @param dto the incoming report from Hospital A
     * @return response with detection result and alert count
     */
    @Transactional
    public OutbreakReportResponseDTO processOutbreakReport(OutbreakReportRequestDTO dto) {
        // ── 1. Validate inputs ────────────────────────────────────────────────
        if (dto.getHospitalId() == null) {
            throw new IllegalArgumentException("hospitalId is required.");
        }
        if (dto.getDiseaseId() == null) {
            throw new IllegalArgumentException("diseaseId is required.");
        }
        if (dto.getReportedCases() == null || dto.getReportedCases() <= 0) {
            throw new IllegalArgumentException("Reported cases must be a positive whole number.");
        }

        Hospital hospital = hospitalRepo.findById(dto.getHospitalId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Hospital not found with id: " + dto.getHospitalId()));

        Disease disease = diseaseRepository.findById(dto.getDiseaseId())
                .orElseThrow(() -> new ResourceNotFoundException(
                        "Disease not found with id: " + dto.getDiseaseId()));

        // ── 2. Apply the threshold rule ───────────────────────────────────────
        boolean outbreakDetected = dto.getReportedCases() >= outbreakThreshold;

        log.info("[OUTBREAK-RULE] Hospital='{}' (id={}) Disease='{}' Cases={} Threshold={} → OutbreakDetected={}",
                hospital.getName(), hospital.getHospitalId(), disease.getName(),
                dto.getReportedCases(), outbreakThreshold, outbreakDetected);

        // ── 3. Save the report ────────────────────────────────────────────────
        OutbreakReport report = OutbreakReport.builder()
                .hospital(hospital)
                .disease(disease)
                .reportedCases(dto.getReportedCases())
                .outbreakDetected(outbreakDetected)
                .build();
        report = outbreakReportRepository.save(report);
        log.info("[OUTBREAK-RULE] OutbreakReport #{} saved (outbreakDetected={})", report.getReportId(), outbreakDetected);

        // ── 4. If outbreak detected, notify receiving hospitals ────────────────
        int alertsCreated = 0;
        String message;

        if (outbreakDetected) {
            alertsCreated = createAlertsForReceivingHospitals(hospital, report);
            message = String.format(
                    "OUTBREAK DETECTED: %d cases of %s reported at %s (threshold: %d). %d alert(s) created.",
                    dto.getReportedCases(), disease.getName(), hospital.getName(),
                    outbreakThreshold, alertsCreated);
            log.info("[OUTBREAK-RULE] {}", message);
        } else {
            message = String.format(
                    "Report saved. No outbreak detected: %d cases below threshold of %d.",
                    dto.getReportedCases(), outbreakThreshold);
            log.info("[OUTBREAK-RULE] {}", message);
        }

        // ── 5. Build and return response ──────────────────────────────────────
        return OutbreakReportResponseDTO.builder()
                .reportId(report.getReportId())
                .hospitalName(hospital.getName())
                .diseaseName(disease.getName())
                .reportedCases(dto.getReportedCases())
                .threshold(outbreakThreshold)
                .outbreakDetected(outbreakDetected)
                .alertsCreated(alertsCreated)
                .createdAt(report.getCreatedAt())
                .message(message)
                .build();
    }

    /**
     * Determines which hospitals should receive alerts for the given outbreak:
     *
     *   Step 1 — Check sc_hospital_connections for explicit entries.
     *             If found, use those exclusively (administrator-configured topology).
     *
     *   Step 2 — Fallback: if no explicit connections exist, use the Haversine
     *             nearest-hospitals query from HospitalRepo to find hospitals within
     *             aura.outbreak.proximity.km of the affected hospital.
     *             The affected hospital itself is excluded from the results.
     *             Requires the affected hospital to have non-null lat/lon.
     *
     * Duplicate alerts for the same report+hospital pair are skipped to ensure
     * idempotency when the same outbreak report is processed more than once.
     *
     * @param affectedHospital Hospital A (the one reporting the outbreak)
     * @param report           the saved OutbreakReport
     * @return number of new alerts created
     */
    private int createAlertsForReceivingHospitals(Hospital affectedHospital, OutbreakReport report) {
        List<Hospital> receivingHospitals = new ArrayList<>();

        // ── Step 1: Explicit connections ──────────────────────────────────────
        List<HospitalConnection> connections =
                hospitalConnectionRepository.findByHospital(affectedHospital);

        if (!connections.isEmpty()) {
            log.info("[OUTBREAK-RULE] Using {} explicit connection(s) for hospital '{}' (id={}).",
                    connections.size(), affectedHospital.getName(), affectedHospital.getHospitalId());
            connections.forEach(c -> receivingHospitals.add(c.getConnectedHospital()));
        } else {
            // ── Step 2: Geographical proximity fallback ───────────────────────
            log.warn("[OUTBREAK-RULE] No explicit connections found for hospital '{}' (id={})." +
                            " Falling back to geographical proximity (radius={}km, max={}).",
                    affectedHospital.getName(), affectedHospital.getHospitalId(),
                    proximityRadiusKm, proximityMaxResults);

            if (affectedHospital.getLatitude() == null || affectedHospital.getLongitude() == null) {
                log.warn("[OUTBREAK-RULE] Hospital '{}' has no coordinates. Cannot determine nearby hospitals." +
                        " No alerts created.", affectedHospital.getName());
                return 0;
            }

            // Query all hospitals and calculate distance in Java to avoid PostgreSQL acos() range error
            List<Hospital> allHospitals = hospitalRepo.findAll();
            record HospitalCandidate(Hospital hospital, double distanceKm) {}

            List<HospitalCandidate> candidates = new ArrayList<>();
            for (Hospital h : allHospitals) {
                // Exclude the affected hospital itself
                if (h.getHospitalId().equals(affectedHospital.getHospitalId())) {
                    continue;
                }
                if (h.getLatitude() == null || h.getLongitude() == null) {
                    continue;
                }
                double distKm = haversineKm(
                        affectedHospital.getLatitude(), affectedHospital.getLongitude(),
                        h.getLatitude(), h.getLongitude());
                if (distKm <= proximityRadiusKm) {
                    candidates.add(new HospitalCandidate(h, distKm));
                    log.info("[OUTBREAK-RULE] Proximity: hospital '{}' (id={}) is {:.2f} km away — eligible.",
                            h.getName(), h.getHospitalId(), distKm);
                } else {
                    log.debug("[OUTBREAK-RULE] Proximity: hospital '{}' (id={}) is {:.2f} km — outside radius.",
                            h.getName(), h.getHospitalId(), distKm);
                }
            }

            candidates.sort(Comparator.comparingDouble(HospitalCandidate::distanceKm));
            int limit = Math.min(candidates.size(), proximityMaxResults);
            for (int i = 0; i < limit; i++) {
                receivingHospitals.add(candidates.get(i).hospital());
            }

            if (receivingHospitals.isEmpty()) {
                log.warn("[OUTBREAK-RULE] No hospitals within {}km of '{}'. No alerts created.",
                        proximityRadiusKm, affectedHospital.getName());
                return 0;
            }
        }

        // ── Collect hospital IDs that already have an alert for this report ──
        Set<Integer> alreadyAlerted = supplyAlertRepository
                .findByOutbreakReport_ReportId(report.getReportId())
                .stream()
                .map(a -> a.getReceivingHospital().getHospitalId())
                .collect(Collectors.toSet());

        // ── Create one alert per eligible receiving hospital ─────────────────
        int count = 0;
        Integer affectedHospitalId = affectedHospital.getHospitalId();
        Integer diseaseId = report.getDisease().getDiseaseId();
        for (Hospital receivingHospital : receivingHospitals) {
            Integer receivingHospitalId = receivingHospital.getHospitalId();
            if (alreadyAlerted.contains(receivingHospitalId)) {
                log.info("[OUTBREAK-RULE] Alert for hospital '{}' (id={}) already exists for report #{}. Skipping.",
                        receivingHospital.getName(), receivingHospitalId, report.getReportId());
                continue;
            }

            boolean activeAlertExists = supplyAlertRepository
                    .existsByReceivingHospital_HospitalIdAndOutbreakReport_Hospital_HospitalIdAndOutbreakReport_Disease_DiseaseIdAndStatus(
                            receivingHospitalId,
                            affectedHospitalId,
                            diseaseId,
                            SupplyAlert.AlertStatus.PENDING);
            if (activeAlertExists) {
                log.info("[OUTBREAK-RULE] Active PENDING alert already exists for receiving hospital '{}' (id={}), affected hospital id={}, disease id={}. Skipping duplicate alert.",
                        receivingHospital.getName(), receivingHospitalId, affectedHospitalId, diseaseId);
                continue;
            }

            try {
                SupplyAlert alert = SupplyAlert.builder()
                        .outbreakReport(report)
                        .receivingHospital(receivingHospital)
                        .status(SupplyAlert.AlertStatus.PENDING)
                        .build();
                supplyAlertRepository.save(alert);

                log.info("[OUTBREAK-RULE] Alert created for hospital '{}' (id={}) — report #{}.",
                        receivingHospital.getName(), receivingHospitalId, report.getReportId());
                count++;
            } catch (Exception ex) {
                log.error("[OUTBREAK-RULE] Failed to create alert for hospital '{}' (id={}): {}",
                        receivingHospital.getName(), receivingHospitalId, ex.getMessage(), ex);
            }
        }

        log.info("[OUTBREAK-RULE] Total alerts created for report #{}: {}", report.getReportId(), count);
        return count;
    }

    /**
     * Haversine formula: returns the great-circle distance in kilometres
     * between two points given their latitude and longitude in decimal degrees.
     */
    private static double haversineKm(double lat1, double lon1, double lat2, double lon2) {
        final double R = 6371.0; // Earth's mean radius in km
        double dLat = Math.toRadians(lat2 - lat1);
        double dLon = Math.toRadians(lon2 - lon1);
        double a = Math.sin(dLat / 2) * Math.sin(dLat / 2)
                + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2))
                * Math.sin(dLon / 2) * Math.sin(dLon / 2);
        return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    /**
     * Returns the currently configured outbreak threshold.
     * Useful for exposing configuration via API.
     */
    public int getOutbreakThreshold() {
        return outbreakThreshold;
    }
}
