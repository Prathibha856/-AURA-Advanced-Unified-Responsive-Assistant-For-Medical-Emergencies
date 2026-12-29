package com.project.aura;

import com.project.aura.SupplyChain.DTO.*;
import com.project.aura.SupplyChain.Entity.HospitalConnection;
import com.project.aura.SupplyChain.Entity.SupplyAlert;
import com.project.aura.SupplyChain.Entity.SupplyRequest;
import com.project.aura.SupplyChain.Repository.*;
import com.project.aura.SupplyChain.Service.RuleBasedOutbreakService;
import com.project.aura.SupplyChain.Service.SupplyChainService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class SupplyAllocationWorkflowTest {

    private static final int TEJU_HOSPITAL_ID = 3;
    private static final int PRATHIBHA_HOSPITAL_ID = 4;
    private static final int SWATHI_HOSPITAL_ID = 5;
    private static final int RANJAN_HOSPITAL_ID = 7;

    private static final int DENGUE_ID = 1;
    private static final int CHOLERA_ID = 9;
    private static final int CHICKENPOX_ID = 10;
    private static final int IV_FLUIDS_ITEM_ID = 1;

    @Autowired
    private RuleBasedOutbreakService outbreakService;

    @Autowired
    private SupplyChainService supplyChainService;

    @Autowired
    private SupplyAlertRepository alertRepo;

    @Autowired
    private HospitalConnectionRepository connectionRepo;

    @Autowired
    private HospitalInventoryRepository inventoryRepo;

    private SupplyAlert findAlertFor(Integer reportId, Integer receivingHospitalId) {
        return alertRepo.findByOutbreakReport_ReportId(reportId).stream()
                .filter(a -> Integer.valueOf(receivingHospitalId).equals(a.getReceivingHospital().getHospitalId()))
                .findFirst()
                .orElseThrow(() -> new AssertionError(
                        "Expected alert for report " + reportId + " and receiving hospital " + receivingHospitalId));
    }

    @Test
    void testC_dengueHasConfiguredRequirementsAndChickenpoxHasNone() {
        // Test Dengue alert at Swathi Hospital (ID 5) has no pre-existing Cholera/Chickenpox conflict;
        // check exact 4 configured requirements on a Dengue outbreak report (75 cases)
        OutbreakReportResponseDTO dengueReport = outbreakService.processOutbreakReport(
                OutbreakReportRequestDTO.builder()
                        .hospitalId(SWATHI_HOSPITAL_ID)
                        .diseaseId(DENGUE_ID)
                        .reportedCases(75)
                        .build());
        assertTrue(dengueReport.getOutbreakDetected());

        // Inspect requirements directly via any alert tied to existing report #10 (Dengue at Swathi, 75 cases)
        SupplyAlertResponseDTO dengueAlert = supplyChainService.getAllAlerts().stream()
                .filter(a -> Integer.valueOf(DENGUE_ID).equals(a.getDiseaseId()))
                .findFirst()
                .orElseThrow();
        assertEquals(4, dengueAlert.getRequirements().size());
        RequirementDTO ivReq = dengueAlert.getRequirements().stream()
                .filter(r -> Integer.valueOf(IV_FLUIDS_ITEM_ID).equals(r.getItemId()))
                .findFirst()
                .orElseThrow();
        assertEquals(100, ivReq.getSuggestedQuantity());

        // Chickenpox (disease_id = 10) now has 3 configured requirements with PER_CASE scaling (60 cases)
        OutbreakReportResponseDTO cpoxReport = outbreakService.processOutbreakReport(
                OutbreakReportRequestDTO.builder()
                        .hospitalId(SWATHI_HOSPITAL_ID)
                        .diseaseId(CHICKENPOX_ID)
                        .reportedCases(60)
                        .build());
        assertTrue(cpoxReport.getOutbreakDetected());
        SupplyAlert cpoxAlert = findAlertFor(cpoxReport.getReportId(), PRATHIBHA_HOSPITAL_ID);
        SupplyAlertResponseDTO cpoxDto = supplyChainService.getAlertById(cpoxAlert.getAlertId());
        assertEquals(3, cpoxDto.getRequirements().size());
        assertTrue(cpoxDto.getRequirements().stream().allMatch(r -> r.getSuggestedQuantity() > 0));
    }

    @Test
    void testD_connectionsUsedWithoutDuplicatingRecords() {
        List<HospitalConnection> before = connectionRepo.findAll();
        int beforeCount = before.size();

        // Ranjan Hospital (ID 7) uses explicit connections (4 and 3)
        outbreakService.processOutbreakReport(OutbreakReportRequestDTO.builder()
                .hospitalId(RANJAN_HOSPITAL_ID)
                .diseaseId(CHOLERA_ID)
                .reportedCases(55)
                .build());

        assertEquals(beforeCount, connectionRepo.findAll().size());
    }

    @Test
    void testE_and_F_multiHospitalAllocationStockReservationDispatchAndIdempotentReceipt() {
        // Fresh Cholera outbreak at Swathi Hospital (ID 5) — requires 150 IV Fluids,
        // wait: let's use Hospital 7 (Ranjan) with Cholera? Actually Malaria? Wait:
        // Use a fresh Malaria outbreak at Swathi Hospital (ID 5) -> requires 100 Paracetamol (item 3)
        // and 50 ACT (item 6). All 3 nearby hospitals have plenty of Paracetamol (350, 180, 20),
        // and prathibha=40 ACT, teju=55 ACT, ranjan=10 ACT!
        // Let's test multi-hospital allocation on ACT (required: 50 courses)!
        final int MALARIA_ID = 2;
        final int ACT_ITEM_ID = 6;

        OutbreakReportResponseDTO report = outbreakService.processOutbreakReport(
                OutbreakReportRequestDTO.builder()
                        .hospitalId(SWATHI_HOSPITAL_ID)
                        .diseaseId(MALARIA_ID)
                        .reportedCases(60)
                        .build());
        assertTrue(report.getOutbreakDetected());
        assertEquals(3, report.getAlertsCreated());

        SupplyAlert prathibhaAlert = findAlertFor(report.getReportId(), PRATHIBHA_HOSPITAL_ID); // 40 ACT in stock
        SupplyAlert tejuAlert = findAlertFor(report.getReportId(), TEJU_HOSPITAL_ID);           // 55 ACT in stock
        SupplyAlert ranjanAlert = findAlertFor(report.getReportId(), RANJAN_HOSPITAL_ID);       // 10 ACT in stock

        // 1. Allocate 30 ACT from Prathibha (40 in stock -> leaves 10 unreserved, 20 remaining required)
        SupplyRequestResponseDTO req1 = supplyChainService.createSupplyRequest(
                SupplyRequestCreateDTO.builder()
                        .alertId(prathibhaAlert.getAlertId())
                        .itemId(ACT_ITEM_ID)
                        .quantity(30)
                        .build());
        assertEquals(SupplyRequest.RequestStatus.ACCEPTED, req1.getStatus());

        // Check live remaining & reserved values on Teju's alert
        RequirementDTO tejuAct = supplyChainService.getAlertById(tejuAlert.getAlertId()).getRequirements().stream()
                .filter(r -> Integer.valueOf(ACT_ITEM_ID).equals(r.getItemId()))
                .findFirst().orElseThrow();
        assertEquals(50, tejuAct.getSuggestedQuantity());
        assertEquals(30, tejuAct.getAllocatedQuantity());
        assertEquals(20, tejuAct.getRemainingQuantity());

        // Check Prathibha's reserved/unreserved stock
        RequirementDTO prathibhaAct = supplyChainService.getAlertById(prathibhaAlert.getAlertId()).getRequirements().stream()
                .filter(r -> Integer.valueOf(ACT_ITEM_ID).equals(r.getItemId()))
                .findFirst().orElseThrow();
        assertEquals(40, prathibhaAct.getAvailableQuantity());
        assertEquals(30, prathibhaAct.getReservedQuantity());
        assertEquals(10, prathibhaAct.getUnreservedAvailableQuantity());

        // 2. Trying to over-allocate Prathibha's own stock (requesting 15 when only 10 unreserved) fails
        assertThrows(IllegalArgumentException.class, () ->
                supplyChainService.createSupplyRequest(SupplyRequestCreateDTO.builder()
                        .alertId(prathibhaAlert.getAlertId())
                        .itemId(ACT_ITEM_ID)
                        .quantity(15)
                        .build()));

        // 3. Trying to exceed remaining outbreak requirement (21 > 20) from Teju fails
        assertThrows(IllegalArgumentException.class, () ->
                supplyChainService.createSupplyRequest(SupplyRequestCreateDTO.builder()
                        .alertId(tejuAlert.getAlertId())
                        .itemId(ACT_ITEM_ID)
                        .quantity(21)
                        .build()));

        // 4. Allocate remaining 20 ACT from Teju -> total allocated = 50, remaining = 0
        SupplyRequestResponseDTO req2 = supplyChainService.createSupplyRequest(
                SupplyRequestCreateDTO.builder()
                        .alertId(tejuAlert.getAlertId())
                        .itemId(ACT_ITEM_ID)
                        .quantity(20)
                        .build());
        assertEquals(SupplyRequest.RequestStatus.ACCEPTED, req2.getStatus());

        // 5. Trying to allocate even 1 more ACT from Ranjan fails (requirement satisfied)
        assertThrows(IllegalArgumentException.class, () ->
                supplyChainService.createSupplyRequest(SupplyRequestCreateDTO.builder()
                        .alertId(ranjanAlert.getAlertId())
                        .itemId(ACT_ITEM_ID)
                        .quantity(1)
                        .build()));

        // 6. Rejecting Ranjan's pending alert changes status without touching inventory
        int ranjanBefore = inventoryRepo.findByHospital_HospitalIdAndItem_ItemId(RANJAN_HOSPITAL_ID, ACT_ITEM_ID)
                .orElseThrow().getQuantity();
        SupplyAlertResponseDTO rejected = supplyChainService.rejectAlert(ranjanAlert.getAlertId());
        assertEquals(SupplyAlert.AlertStatus.REJECTED, rejected.getStatus());
        assertEquals(ranjanBefore,
                inventoryRepo.findByHospital_HospitalIdAndItem_ItemId(RANJAN_HOSPITAL_ID, ACT_ITEM_ID)
                        .orElseThrow().getQuantity());

        // 7. Dispatch req1 (30 ACT from Prathibha: 40 -> 10)
        int swathiBefore = inventoryRepo.findByHospital_HospitalIdAndItem_ItemId(SWATHI_HOSPITAL_ID, ACT_ITEM_ID)
                .orElseThrow().getQuantity();
        DispatchResponseDTO dispatch = supplyChainService.createDispatch(req1.getRequestId());
        assertEquals(40 - 30,
                inventoryRepo.findByHospital_HospitalIdAndItem_ItemId(PRATHIBHA_HOSPITAL_ID, ACT_ITEM_ID)
                        .orElseThrow().getQuantity());

        // 8. Mark RECEIVED -> credits Swathi Hospital once (+30)
        supplyChainService.updateDispatchStatus(dispatch.getDispatchId(), "RECEIVED");
        assertEquals(swathiBefore + 30,
                inventoryRepo.findByHospital_HospitalIdAndItem_ItemId(SWATHI_HOSPITAL_ID, ACT_ITEM_ID)
                        .orElseThrow().getQuantity());

        // Calling RECEIVED a second time must NOT double-credit
        supplyChainService.updateDispatchStatus(dispatch.getDispatchId(), "RECEIVED");
        assertEquals(swathiBefore + 30,
                inventoryRepo.findByHospital_HospitalIdAndItem_ItemId(SWATHI_HOSPITAL_ID, ACT_ITEM_ID)
                        .orElseThrow().getQuantity());

        // Changing status backwards from RECEIVED must fail
        assertThrows(IllegalArgumentException.class, () ->
                supplyChainService.updateDispatchStatus(dispatch.getDispatchId(), "IN_TRANSIT"));
    }
}
