package com.project.aura;

import com.project.aura.SupplyChain.Controller.OutbreakController;
import com.project.aura.SupplyChain.DTO.OutbreakReportRequestDTO;
import com.project.aura.SupplyChain.DTO.OutbreakReportResponseDTO;
import com.project.aura.SupplyChain.DTO.SupplyAlertResponseDTO;
import com.project.aura.SupplyChain.Entity.Disease;
import com.project.aura.SupplyChain.Entity.OutbreakReport;
import com.project.aura.SupplyChain.Repository.DiseaseRepository;
import com.project.aura.SupplyChain.Repository.OutbreakReportRepository;
import com.project.aura.SupplyChain.Repository.SupplyAlertRepository;
import com.project.aura.SupplyChain.Service.RuleBasedOutbreakService;
import com.project.aura.SupplyChain.Service.SupplyChainService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class DiseaseReportsTest {

    private static final int SWATHI_HOSPITAL_ID = 5;
    private static final int RANJAN_HOSPITAL_ID = 7;
    private static final int MALARIA_DISEASE_ID = 2; // No pre-existing active alerts in live DB

    @Autowired
    private DiseaseRepository diseaseRepository;

    @Autowired
    private OutbreakController outbreakController;

    @Autowired
    private RuleBasedOutbreakService ruleBasedOutbreakService;

    @Autowired
    private SupplyChainService supplyChainService;

    @Autowired
    private OutbreakReportRepository outbreakReportRepository;

    @Autowired
    private SupplyAlertRepository supplyAlertRepository;

    private Authentication swathiAdminAuth() {
        return new UsernamePasswordAuthenticationToken("vathsa", "ignored");
    }

    @Test
    void test1_allTwentyDiseasesExistInDatabase() {
        List<Disease> diseases = diseaseRepository.findAll();
        assertEquals(20, diseases.size());
        assertTrue(diseases.stream().anyMatch(d -> "Dengue".equals(d.getName())));
        assertTrue(diseases.stream().anyMatch(d -> "Malaria".equals(d.getName())));
        assertTrue(diseases.stream().anyMatch(d -> "Rabies".equals(d.getName())));
    }

    @Test
    @WithMockUser(username = "vathsa", authorities = {"HOSPITAL_ADMIN"})
    void test2_belowThresholdSavesReportWithNoAlerts() {
        int threshold = ruleBasedOutbreakService.getOutbreakThreshold();
        int belowThresholdCases = Math.max(1, threshold - 1);

        OutbreakReportRequestDTO req = OutbreakReportRequestDTO.builder()
                .diseaseId(MALARIA_DISEASE_ID)
                .reportedCases(belowThresholdCases)
                .build();

        ResponseEntity<OutbreakReportResponseDTO> response =
                outbreakController.reportOutbreak(req, swathiAdminAuth());

        assertEquals(HttpStatus.OK, response.getStatusCode());
        OutbreakReportResponseDTO body = response.getBody();
        assertNotNull(body);
        assertFalse(body.getOutbreakDetected());
        assertEquals(0, body.getAlertsCreated());
        assertTrue(supplyAlertRepository.findByOutbreakReport_ReportId(body.getReportId()).isEmpty());

        OutbreakReport saved = outbreakReportRepository.findById(body.getReportId()).orElseThrow();
        assertEquals(SWATHI_HOSPITAL_ID, saved.getHospital().getHospitalId());
        assertEquals(MALARIA_DISEASE_ID, saved.getDisease().getDiseaseId());
    }

    @Test
    @WithMockUser(username = "vathsa", authorities = {"HOSPITAL_ADMIN"})
    void test3_thresholdReachedCreatesAlertsAndPreventsDuplicatePendingAlerts() {
        int threshold = ruleBasedOutbreakService.getOutbreakThreshold();

        // First report reaches threshold -> creates alerts for connected/nearby hospitals
        OutbreakReportRequestDTO firstReq = OutbreakReportRequestDTO.builder()
                .diseaseId(MALARIA_DISEASE_ID)
                .reportedCases(threshold)
                .build();

        ResponseEntity<OutbreakReportResponseDTO> firstResp =
                outbreakController.reportOutbreak(firstReq, swathiAdminAuth());
        assertEquals(HttpStatus.CREATED, firstResp.getStatusCode());
        OutbreakReportResponseDTO firstBody = firstResp.getBody();
        assertNotNull(firstBody);
        assertTrue(firstBody.getOutbreakDetected());
        assertTrue(firstBody.getAlertsCreated() > 0);

        // Verify alerts appear in the existing Supply Admin alert query
        List<SupplyAlertResponseDTO> allAlerts = supplyChainService.getAllAlerts();
        assertTrue(allAlerts.stream().anyMatch(a ->
                firstBody.getReportId().equals(a.getReportId())
                        && Integer.valueOf(SWATHI_HOSPITAL_ID).equals(a.getAffectedHospitalId())
                        && Integer.valueOf(MALARIA_DISEASE_ID).equals(a.getDiseaseId())));

        // Verify active outbreak report appears in active outbreaks query
        assertTrue(supplyChainService.getActiveOutbreaks().stream()
                .anyMatch(r -> firstBody.getReportId().equals(r.getReportId())));

        // Second submission for same hospital & disease while PENDING alerts exist -> saves report, 0 duplicate alerts
        OutbreakReportRequestDTO secondReq = OutbreakReportRequestDTO.builder()
                .diseaseId(MALARIA_DISEASE_ID)
                .reportedCases(threshold + 10)
                .build();

        ResponseEntity<OutbreakReportResponseDTO> secondResp =
                outbreakController.reportOutbreak(secondReq, swathiAdminAuth());
        OutbreakReportResponseDTO secondBody = secondResp.getBody();
        assertNotNull(secondBody);
        assertTrue(secondBody.getOutbreakDetected());
        assertEquals(0, secondBody.getAlertsCreated());
    }

    @Test
    @WithMockUser(username = "vathsa", authorities = {"HOSPITAL_ADMIN"})
    void test4_hospitalAssociationEnforcedAndCrossHospitalSubmissionBlocked() {
        // Attempt to submit on behalf of another hospital (Ranjan Hospital ID 7) as Swathi Admin (ID 5)
        OutbreakReportRequestDTO spoofedReq = OutbreakReportRequestDTO.builder()
                .hospitalId(RANJAN_HOSPITAL_ID)
                .diseaseId(MALARIA_DISEASE_ID)
                .reportedCases(10)
                .build();

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> outbreakController.reportOutbreak(spoofedReq, swathiAdminAuth()));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());

        // My-hospital history strictly returns only Swathi Hospital (ID 5) reports
        ResponseEntity<List<OutbreakReport>> myReports =
                outbreakController.getMyHospitalOutbreaks(swathiAdminAuth());
        assertNotNull(myReports.getBody());
        assertTrue(myReports.getBody().stream()
                .allMatch(r -> Integer.valueOf(SWATHI_HOSPITAL_ID).equals(r.getHospital().getHospitalId())));
    }

    @Test
    @WithMockUser(username = "vathsa", authorities = {"HOSPITAL_ADMIN"})
    void test5_nonPositiveCasesRejected() {
        OutbreakReportRequestDTO zeroReq = OutbreakReportRequestDTO.builder()
                .diseaseId(MALARIA_DISEASE_ID)
                .reportedCases(0)
                .build();

        assertThrows(IllegalArgumentException.class,
                () -> outbreakController.reportOutbreak(zeroReq, swathiAdminAuth()));

        OutbreakReportRequestDTO negReq = OutbreakReportRequestDTO.builder()
                .diseaseId(MALARIA_DISEASE_ID)
                .reportedCases(-5)
                .build();

        assertThrows(IllegalArgumentException.class,
                () -> outbreakController.reportOutbreak(negReq, swathiAdminAuth()));
    }
}
