package com.project.aura;

import com.project.aura.SupplyChain.DTO.OutbreakReportRequestDTO;
import com.project.aura.SupplyChain.DTO.OutbreakReportResponseDTO;
import com.project.aura.SupplyChain.DTO.RequirementDTO;
import com.project.aura.SupplyChain.DTO.SupplyAlertResponseDTO;
import com.project.aura.SupplyChain.Entity.Disease;
import com.project.aura.SupplyChain.Entity.DiseaseRequirement;
import com.project.aura.SupplyChain.Entity.SupplyAlert;
import com.project.aura.SupplyChain.Repository.DiseaseRepository;
import com.project.aura.SupplyChain.Repository.DiseaseRequirementRepository;
import com.project.aura.SupplyChain.Repository.SupplyAlertRepository;
import com.project.aura.SupplyChain.Service.RuleBasedOutbreakService;
import com.project.aura.SupplyChain.Service.SupplyChainService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class AllDiseasesRequirementsTest {

    private static final int SWATHI_HOSPITAL_ID = 5;
    private static final int PRATHIBHA_HOSPITAL_ID = 4;

    @Autowired
    private DiseaseRepository diseaseRepository;

    @Autowired
    private DiseaseRequirementRepository requirementRepository;

    @Autowired
    private RuleBasedOutbreakService outbreakService;

    @Autowired
    private SupplyChainService supplyChainService;

    @Autowired
    private SupplyAlertRepository alertRepository;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    @Test
    void allTwentyDiseasesHaveValidUniqueConfigurationsAndQuantityRules() {
        List<Disease> diseases = diseaseRepository.findAll();
        assertEquals(20, diseases.size(), "Expected exactly 20 diseases in sc_diseases");

        // Verify no duplicate (disease_id, item_id) pairs in database
        Integer duplicateCount = jdbcTemplate.queryForObject(
                """
                SELECT COUNT(*) FROM (
                    SELECT disease_id, item_id
                    FROM sc_disease_requirements
                    GROUP BY disease_id, item_id
                    HAVING COUNT(*) > 1
                ) dup
                """,
                Integer.class);
        assertEquals(0, duplicateCount, "Duplicate disease-to-item mappings must not exist");

        for (Disease disease : diseases) {
            List<DiseaseRequirement> reqs = requirementRepository.findByDisease_DiseaseId(disease.getDiseaseId());
            assertFalse(reqs.isEmpty(),
                    "Disease lacks supply requirements: " + disease.getDiseaseId() + " (" + disease.getName() + ")");

            Set<Integer> seenItemIds = new HashSet<>();
            for (DiseaseRequirement req : reqs) {
                assertNotNull(req.getItem(), "Requirement must reference a valid inventory item");
                assertTrue(seenItemIds.add(req.getItem().getItemId()),
                        "Duplicate item mapping for disease " + disease.getName());
                assertNotNull(req.getItem().getUnit(), "Inventory item must have a unit");
                assertFalse(req.getItem().getUnit().isBlank(), "Inventory item unit must not be blank");

                String mode = req.getQuantityMode();
                assertTrue("FIXED".equals(mode) || "PER_CASE".equals(mode),
                        "Invalid quantity_mode '" + mode + "' for disease " + disease.getName());

                if ("FIXED".equals(mode)) {
                    assertTrue(req.getSuggestedQuantity() != null && req.getSuggestedQuantity() > 0,
                            "FIXED rule must have positive suggested_quantity");
                } else {
                    assertTrue(req.getPerCaseFactor() != null && req.getPerCaseFactor() > 0,
                            "PER_CASE rule must have positive per_case_factor");
                    assertTrue(req.getMinQuantity() != null && req.getMinQuantity() > 0,
                            "PER_CASE rule must have positive min_quantity");
                }
                assertTrue(req.calculateSuggestedQuantity(60) > 0,
                        "Calculated quantity for 60 cases must be positive for " + disease.getName());
            }
        }
    }

    @Test
    void dengueBaselineConfigurationIsPreserved() {
        List<DiseaseRequirement> dengueReqs = requirementRepository.findByDisease_DiseaseId(1);
        assertEquals(4, dengueReqs.size());
        Map<String, Integer> byItem = dengueReqs.stream()
                .collect(Collectors.toMap(r -> r.getItem().getName(), DiseaseRequirement::getSuggestedQuantity));

        assertEquals(100, byItem.get("IV Fluids (Normal Saline / Ringer Lactate)"));
        assertEquals(50, byItem.get("Dengue NS1 Antigen Rapid Test Kits"));
        assertEquals(200, byItem.get("Paracetamol 650mg Tablets"));
        assertEquals(20, byItem.get("Platelet Transfusion Sets"));
        assertTrue(dengueReqs.stream().allMatch(r -> "FIXED".equals(r.getQuantityMode())));
    }

    @Test
    void outbreakAlertsGenerateQuantitiesForAllTwentyDiseasesAndShowZeroWhenUnstocked() {
        List<Disease> diseases = diseaseRepository.findAll();

        for (Disease disease : diseases) {
            OutbreakReportResponseDTO report = outbreakService.processOutbreakReport(
                    OutbreakReportRequestDTO.builder()
                            .hospitalId(SWATHI_HOSPITAL_ID)
                            .diseaseId(disease.getDiseaseId())
                            .reportedCases(60)
                            .build());
            assertTrue(report.getOutbreakDetected(), "Expected outbreak detected for " + disease.getName());

            SupplyAlert alert = alertRepository.findByOutbreakReport_ReportId(report.getReportId()).stream()
                    .findFirst()
                    .orElseGet(() -> alertRepository.findAll().stream()
                            .filter(a -> a.getOutbreakReport().getDisease().getDiseaseId().equals(disease.getDiseaseId())
                                    && a.getReceivingHospital().getHospitalId().equals(PRATHIBHA_HOSPITAL_ID))
                            .findFirst()
                            .orElseThrow(() -> new AssertionError("No alert found for " + disease.getName())));

            SupplyAlertResponseDTO dto = supplyChainService.getAlertById(alert.getAlertId());
            assertFalse(dto.getRequirements().isEmpty(),
                    "Alert DTO must include requirements for " + disease.getName());
            for (RequirementDTO r : dto.getRequirements()) {
                assertTrue(r.getSuggestedQuantity() != null && r.getSuggestedQuantity() > 0,
                        "Suggested qty must be > 0 for " + disease.getName() + " / " + r.getItemName());
                assertNotNull(r.getUnit());
                assertFalse(r.getUnit().isBlank());
                assertTrue(r.getAvailableQuantity() >= 0);
            }
        }

        // Verify a newly added item with no hospital stock row accurately reports 0 (not fabricated)
        SupplyAlert rabiesAlert = alertRepository.findAll().stream()
                .filter(a -> Integer.valueOf(20).equals(a.getOutbreakReport().getDisease().getDiseaseId())
                        && Integer.valueOf(PRATHIBHA_HOSPITAL_ID).equals(a.getReceivingHospital().getHospitalId()))
                .findFirst()
                .orElseThrow();
        SupplyAlertResponseDTO rabiesDto = supplyChainService.getAlertById(rabiesAlert.getAlertId());
        RequirementDTO vaccineReq = rabiesDto.getRequirements().stream()
                .filter(r -> r.getItemName().contains("Rabies Vaccine"))
                .findFirst()
                .orElseThrow();
        assertEquals(240, vaccineReq.getSuggestedQuantity()); // ceil(60 * 4.0) = 240 vials
        assertEquals(0, vaccineReq.getAvailableQuantity());   // no fabricated stock row
    }
}
