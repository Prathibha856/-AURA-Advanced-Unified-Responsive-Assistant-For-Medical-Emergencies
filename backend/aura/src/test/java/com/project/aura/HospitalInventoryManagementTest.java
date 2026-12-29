package com.project.aura;

import com.project.aura.SupplyChain.Controller.SupplyWorkflowController;
import com.project.aura.SupplyChain.DTO.*;
import com.project.aura.SupplyChain.Entity.SupplyAlert;
import com.project.aura.SupplyChain.Repository.HospitalInventoryRepository;
import com.project.aura.SupplyChain.Repository.InventoryItemRepository;
import com.project.aura.SupplyChain.Repository.SupplyAlertRepository;
import com.project.aura.SupplyChain.Service.RuleBasedOutbreakService;
import com.project.aura.SupplyChain.Service.SupplyChainService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class HospitalInventoryManagementTest {

    private static final int HOSPITAL_7_RANJAN = 7;
    private static final int HOSPITAL_4_PRATHIBHA = 4;
    private static final int HOSPITAL_5_SWATHI = 5;
    private static final int IV_FLUIDS_ITEM_ID = 1;
    private static final int MALARIA_RDT_ITEM_ID = 8; // Not initially stocked at Hospital 7

    @Autowired
    private SupplyWorkflowController workflowController;

    @Autowired
    private SupplyChainService supplyChainService;

    @Autowired
    private RuleBasedOutbreakService outbreakService;

    @Autowired
    private InventoryItemRepository itemRepo;

    @Autowired
    private HospitalInventoryRepository inventoryRepo;

    @Autowired
    private SupplyAlertRepository alertRepo;

    private Authentication hospital7AdminAuth() {
        return new UsernamePasswordAuthenticationToken("teju", "ignored");
    }

    @Test
    @WithMockUser(username = "teju", authorities = {"HOSPITAL_ADMIN"})
    void scenarios1_to_9_addExistingAndNewItemIsolateHospitalsAndReflectInSupplyChain() {
        long catalogueCountBefore = itemRepo.count();
        assertEquals(29, catalogueCountBefore, "Catalogue must contain all 29 items");

        int h7IvBefore = inventoryRepo
                .findByHospital_HospitalIdAndItem_ItemId(HOSPITAL_7_RANJAN, IV_FLUIDS_ITEM_ID)
                .orElseThrow().getQuantity();
        int h4IvBefore = inventoryRepo
                .findByHospital_HospitalIdAndItem_ItemId(HOSPITAL_4_PRATHIBHA, IV_FLUIDS_ITEM_ID)
                .orElseThrow().getQuantity();
        assertTrue(inventoryRepo
                .findByHospital_HospitalIdAndItem_ItemId(HOSPITAL_7_RANJAN, MALARIA_RDT_ITEM_ID)
                .isEmpty(), "Item 8 should not exist initially at Hospital 7");

        // 1. Hospital 7 adds +100 IV Fluids to existing record
        ResponseEntity<InventoryStockDTO> ivResp = workflowController.addHospitalInventory(
                InventoryAddRequestDTO.builder()
                        .itemId(IV_FLUIDS_ITEM_ID)
                        .quantity(BigDecimal.valueOf(100))
                        .build(),
                hospital7AdminAuth());
        assertNotNull(ivResp.getBody());
        assertEquals(h7IvBefore + 100, ivResp.getBody().getAvailableQuantity());

        // 2 & 3. Hospital 7 adds +50 Malaria RDT Kits (item 8, new row from 29-item catalogue)
        ResponseEntity<InventoryStockDTO> rdtResp = workflowController.addHospitalInventory(
                InventoryAddRequestDTO.builder()
                        .itemId(MALARIA_RDT_ITEM_ID)
                        .quantity(BigDecimal.valueOf(50))
                        .build(),
                hospital7AdminAuth());
        assertNotNull(rdtResp.getBody());
        assertEquals(50, rdtResp.getBody().getAvailableQuantity());
        assertEquals(catalogueCountBefore, itemRepo.count(), "Global catalogue must never be modified");

        // 4. Hospital 4 stock remains completely unchanged
        int h4IvAfter = inventoryRepo
                .findByHospital_HospitalIdAndItem_ItemId(HOSPITAL_4_PRATHIBHA, IV_FLUIDS_ITEM_ID)
                .orElseThrow().getQuantity();
        assertEquals(h4IvBefore, h4IvAfter);

        // 5 & 6. Supply Admin inventory lookup reflects updated persisted quantities
        HospitalInventoryResponseDTO h7Inv = supplyChainService.getInventoryForHospital(HOSPITAL_7_RANJAN);
        InventoryStockDTO h7IvDto = h7Inv.getInventory().stream()
                .filter(i -> Integer.valueOf(IV_FLUIDS_ITEM_ID).equals(i.getItemId()))
                .findFirst().orElseThrow();
        InventoryStockDTO h7RdtDto = h7Inv.getInventory().stream()
                .filter(i -> Integer.valueOf(MALARIA_RDT_ITEM_ID).equals(i.getItemId()))
                .findFirst().orElseThrow();
        assertEquals(h7IvBefore + 100, h7IvDto.getAvailableQuantity());
        assertEquals(50, h7RdtDto.getAvailableQuantity());

        // 7. Supply Admin sees & allocates newly stocked Malaria RDT kits at Hospital 7 for an outbreak at Hospital 5
        OutbreakReportResponseDTO report = outbreakService.processOutbreakReport(
                OutbreakReportRequestDTO.builder()
                        .hospitalId(HOSPITAL_5_SWATHI)
                        .diseaseId(2) // Malaria
                        .reportedCases(50)
                        .build());
        SupplyAlert h7Alert = alertRepo.findByOutbreakReport_ReportId(report.getReportId()).stream()
                .filter(a -> Integer.valueOf(HOSPITAL_7_RANJAN).equals(a.getReceivingHospital().getHospitalId()))
                .findFirst().orElseThrow();

        SupplyAlertResponseDTO alertDto = supplyChainService.getAlertById(h7Alert.getAlertId());
        RequirementDTO rdtReq = alertDto.getRequirements().stream()
                .filter(r -> Integer.valueOf(MALARIA_RDT_ITEM_ID).equals(r.getItemId()))
                .findFirst().orElseThrow();
        assertEquals(50, rdtReq.getAvailableQuantity());
        assertEquals(50, rdtReq.getUnreservedAvailableQuantity());

        // Allocate 35 Malaria RDT kits from Hospital 7
        SupplyRequestResponseDTO req = supplyChainService.createSupplyRequest(
                SupplyRequestCreateDTO.builder()
                        .alertId(h7Alert.getAlertId())
                        .itemId(MALARIA_RDT_ITEM_ID)
                        .quantity(35)
                        .build());
        // Accepting request does NOT deduct stock yet
        assertEquals(50, inventoryRepo
                .findByHospital_HospitalIdAndItem_ItemId(HOSPITAL_7_RANJAN, MALARIA_RDT_ITEM_ID)
                .orElseThrow().getQuantity());

        // 8. Dispatch deducts Hospital 7 stock: 50 -> 15
        DispatchResponseDTO dispatch = supplyChainService.createDispatch(req.getRequestId());
        assertEquals(15, inventoryRepo
                .findByHospital_HospitalIdAndItem_ItemId(HOSPITAL_7_RANJAN, MALARIA_RDT_ITEM_ID)
                .orElseThrow().getQuantity());

        // 9. Receipt credits Hospital 5 once (+35); repeat RECEIVED does not double-credit
        supplyChainService.updateDispatchStatus(dispatch.getDispatchId(), "RECEIVED");
        assertEquals(35, inventoryRepo
                .findByHospital_HospitalIdAndItem_ItemId(HOSPITAL_5_SWATHI, MALARIA_RDT_ITEM_ID)
                .orElseThrow().getQuantity());
        supplyChainService.updateDispatchStatus(dispatch.getDispatchId(), "RECEIVED");
        assertEquals(35, inventoryRepo
                .findByHospital_HospitalIdAndItem_ItemId(HOSPITAL_5_SWATHI, MALARIA_RDT_ITEM_ID)
                .orElseThrow().getQuantity());
    }

    @Test
    @WithMockUser(username = "rakshith", authorities = {"PATIENT"})
    void scenario10_patientCannotAddInventory() {
        Authentication auth = new UsernamePasswordAuthenticationToken("rakshith", "ignored");
        assertThrows(AccessDeniedException.class, () ->
                workflowController.addHospitalInventory(
                        InventoryAddRequestDTO.builder()
                                .itemId(IV_FLUIDS_ITEM_ID)
                                .quantity(BigDecimal.valueOf(10))
                                .build(),
                        auth));
    }

    @Test
    @WithMockUser(username = "ranjan", authorities = {"SUPPLY_ADMIN"})
    void scenario10b_supplyAdminCannotUseHospitalAddInventoryEndpoint() {
        Authentication auth = new UsernamePasswordAuthenticationToken("ranjan", "ignored");
        assertThrows(AccessDeniedException.class, () ->
                workflowController.addHospitalInventory(
                        InventoryAddRequestDTO.builder()
                                .itemId(IV_FLUIDS_ITEM_ID)
                                .quantity(BigDecimal.valueOf(10))
                                .build(),
                        auth));
    }

    @Test
    @WithMockUser(username = "teju", authorities = {"HOSPITAL_ADMIN"})
    void scenario11_rejectsNegativeZeroAndDecimalQuantities() {
        Authentication auth = hospital7AdminAuth();

        assertThrows(IllegalArgumentException.class, () ->
                workflowController.addHospitalInventory(
                        InventoryAddRequestDTO.builder().itemId(IV_FLUIDS_ITEM_ID).quantity(BigDecimal.ZERO).build(),
                        auth));
        assertThrows(IllegalArgumentException.class, () ->
                workflowController.addHospitalInventory(
                        InventoryAddRequestDTO.builder().itemId(IV_FLUIDS_ITEM_ID).quantity(BigDecimal.valueOf(-5)).build(),
                        auth));
        assertThrows(IllegalArgumentException.class, () ->
                workflowController.addHospitalInventory(
                        InventoryAddRequestDTO.builder().itemId(IV_FLUIDS_ITEM_ID).quantity(new BigDecimal("12.5")).build(),
                        auth));
    }

    @Test
    @Transactional(propagation = Propagation.NOT_SUPPORTED)
    void scenario12_concurrentFirstTimeInsertsDoNotDuplicateOrLoseUpdates() throws Exception {
        // Use a catalogue item not stocked at Hospital 7 (item 29: Sterile Wound Care & Dressing Kits)
        final int tempItemId = 29;
        // Guarantee clean pre-state
        inventoryRepo.findByHospital_HospitalIdAndItem_ItemId(HOSPITAL_7_RANJAN, tempItemId)
                .ifPresent(inventoryRepo::delete);

        final int threads = 6;
        final int delta = 10;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch startGate = new CountDownLatch(1);
        List<Future<InventoryStockDTO>> futures = new ArrayList<>();

        try {
            for (int i = 0; i < threads; i++) {
                futures.add(pool.submit(() -> {
                    startGate.await();
                    return supplyChainService.addHospitalInventory(HOSPITAL_7_RANJAN, tempItemId, delta);
                }));
            }
            startGate.countDown();
            for (Future<InventoryStockDTO> f : futures) {
                f.get(15, TimeUnit.SECONDS);
            }

            List<com.project.aura.SupplyChain.Entity.HospitalInventory> rows =
                    inventoryRepo.findByHospital_HospitalId(HOSPITAL_7_RANJAN).stream()
                            .filter(r -> Integer.valueOf(tempItemId).equals(r.getItem().getItemId()))
                            .toList();
            assertEquals(1, rows.size(), "Must produce exactly one row under concurrent inserts");
            assertEquals(threads * delta, rows.get(0).getQuantity(), "No stock updates may be lost");
        } finally {
            pool.shutdownNow();
            inventoryRepo.findByHospital_HospitalIdAndItem_ItemId(HOSPITAL_7_RANJAN, tempItemId)
                    .ifPresent(inventoryRepo::delete);
        }
    }
}
