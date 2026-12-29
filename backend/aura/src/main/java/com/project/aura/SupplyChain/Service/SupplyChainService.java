package com.project.aura.SupplyChain.Service;

import com.project.aura.Entity.Hospital;
import com.project.aura.Exception.ResourceNotFoundException;
import com.project.aura.Repository.HospitalRepo;
import com.project.aura.SupplyChain.DTO.*;
import com.project.aura.SupplyChain.Entity.*;
import com.project.aura.SupplyChain.Repository.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.stream.Collectors;

/**
 * Supply Chain Workflow Service
 *
 * Handles the full supply flow:
 *   Alert → SupplyRequest → Dispatch → Inventory Update
 *
 * All inventory-altering operations are @Transactional to prevent
 * partial updates or negative stock.
 */
@Service
@Transactional(readOnly = true)
public class SupplyChainService {

    private static final Logger log = LoggerFactory.getLogger(SupplyChainService.class);

    private static final List<SupplyRequest.RequestStatus> ALLOCATED_STATUSES = List.of(
            SupplyRequest.RequestStatus.PENDING,
            SupplyRequest.RequestStatus.ACCEPTED,
            SupplyRequest.RequestStatus.FULFILLED
    );

    private static final List<SupplyRequest.RequestStatus> RESERVED_STATUSES = List.of(
            SupplyRequest.RequestStatus.PENDING,
            SupplyRequest.RequestStatus.ACCEPTED
    );

    private final SupplyAlertRepository supplyAlertRepository;
    private final SupplyRequestRepository supplyRequestRepository;
    private final DispatchRepository dispatchRepository;
    private final HospitalInventoryRepository hospitalInventoryRepository;
    private final HospitalRepo hospitalRepo;
    private final InventoryItemRepository inventoryItemRepository;
    private final OutbreakReportRepository outbreakReportRepository;
    private final DiseaseRequirementRepository diseaseRequirementRepository;

    public SupplyChainService(
            SupplyAlertRepository supplyAlertRepository,
            SupplyRequestRepository supplyRequestRepository,
            DispatchRepository dispatchRepository,
            HospitalInventoryRepository hospitalInventoryRepository,
            HospitalRepo hospitalRepo,
            InventoryItemRepository inventoryItemRepository,
            OutbreakReportRepository outbreakReportRepository,
            DiseaseRequirementRepository diseaseRequirementRepository) {
        this.supplyAlertRepository = supplyAlertRepository;
        this.supplyRequestRepository = supplyRequestRepository;
        this.dispatchRepository = dispatchRepository;
        this.hospitalInventoryRepository = hospitalInventoryRepository;
        this.hospitalRepo = hospitalRepo;
        this.inventoryItemRepository = inventoryItemRepository;
        this.outbreakReportRepository = outbreakReportRepository;
        this.diseaseRequirementRepository = diseaseRequirementRepository;
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // ALERT QUERIES
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Returns all alerts for a given receiving hospital, enriched with
     * disease requirements and current inventory for each relevant item.
     */
    public List<SupplyAlertResponseDTO> getAlertsForHospital(Integer hospitalId) {
        return supplyAlertRepository
                .findByReceivingHospital_HospitalId(hospitalId)
                .stream()
                .map(this::toAlertResponseDTO)
                .collect(Collectors.toList());
    }

    /**
     * Returns all alerts in the system (for system-wide admin views).
     */
    public List<SupplyAlertResponseDTO> getAllAlerts() {
        return supplyAlertRepository.findAll()
                .stream()
                .map(this::toAlertResponseDTO)
                .collect(Collectors.toList());
    }

    /**
     * Returns a single alert by ID.
     */
    public SupplyAlertResponseDTO getAlertById(Integer alertId) {
        SupplyAlert alert = supplyAlertRepository.findById(alertId)
                .orElseThrow(() -> new ResourceNotFoundException("Alert not found: " + alertId));
        return toAlertResponseDTO(alert);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // SUPPLY REQUESTS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Creates a supply request: a supply admin at Hospital B/C/D
     * responds to an alert and offers a quantity of an item.
     *
     * This does NOT deduct inventory yet — inventory is deducted when DISPATCHED.
     */
    @Transactional
    public SupplyRequestResponseDTO createSupplyRequest(SupplyRequestCreateDTO dto) {
        SupplyAlert alert = supplyAlertRepository.findById(dto.getAlertId())
                .orElseThrow(() -> new ResourceNotFoundException("Alert not found: " + dto.getAlertId()));

        if (alert.getStatus() == SupplyAlert.AlertStatus.REJECTED ||
                alert.getStatus() == SupplyAlert.AlertStatus.CLOSED) {
            throw new IllegalArgumentException("Cannot create a request for a rejected or closed alert.");
        }

        if (dto.getQuantity() == null || dto.getQuantity() <= 0) {
            throw new IllegalArgumentException("Quantity must be a positive integer.");
        }

        InventoryItem item = inventoryItemRepository.findById(dto.getItemId())
                .orElseThrow(() -> new ResourceNotFoundException("InventoryItem not found: " + dto.getItemId()));

        // Source = the hospital this alert was sent to (B, C, or D)
        Hospital sourceHospital = alert.getReceivingHospital();
        // Destination = the affected hospital (A)
        OutbreakReport report = alert.getOutbreakReport();
        Hospital destinationHospital = report.getHospital();

        // Serialize concurrent allocations for the same outbreak report (across all supplying hospitals)
        outbreakReportRepository.findByIdForUpdate(report.getReportId())
                .orElseThrow(() -> new ResourceNotFoundException("OutbreakReport not found: " + report.getReportId()));

        // Serialize concurrent reservations against the supplying hospital's inventory row
        HospitalInventory sourceInventory = hospitalInventoryRepository
                .findByHospitalAndItemForUpdate(sourceHospital.getHospitalId(), item.getItemId())
                .orElseThrow(() -> new IllegalArgumentException(
                        String.format("Hospital '%s' has no available stock for '%s'.",
                                sourceHospital.getName(), item.getName())));

        int totalStock = sourceInventory.getQuantity();
        int reservedStock = safeInt(supplyRequestRepository.sumReservedBySourceHospitalAndItem(
                sourceHospital.getHospitalId(), item.getItemId(), RESERVED_STATUSES));
        int unreservedAvailable = Math.max(0, totalStock - reservedStock);

        if (dto.getQuantity() > unreservedAvailable) {
            throw new IllegalArgumentException(
                    String.format(
                            "Insufficient unreserved stock at '%s' for '%s': requested %d, available %d (%d total, %d reserved by open requests).",
                            sourceHospital.getName(), item.getName(),
                            dto.getQuantity(), unreservedAvailable, totalStock, reservedStock));
        }

        // Enforce outbreak requirement cap across all supplying hospitals when a requirement is configured
        List<DiseaseRequirement> diseaseReqs = diseaseRequirementRepository
                .findByDisease_DiseaseId(report.getDisease().getDiseaseId());
        DiseaseRequirement matchingReq = diseaseReqs.stream()
                .filter(r -> r.getItem().getItemId().equals(item.getItemId()))
                .findFirst()
                .orElse(null);

        if (matchingReq != null) {
            int requiredQty = matchingReq.calculateSuggestedQuantity(report.getReportedCases());
            int alreadyAllocated = safeInt(supplyRequestRepository.sumAllocatedByReportAndItem(
                    report.getReportId(), item.getItemId(), ALLOCATED_STATUSES));
            int remainingRequired = Math.max(0, requiredQty - alreadyAllocated);

            if (dto.getQuantity() > remainingRequired) {
                throw new IllegalArgumentException(
                        String.format(
                                "Offer quantity %d exceeds remaining required quantity (%d) for '%s' (required: %d, already allocated: %d).",
                                dto.getQuantity(), remainingRequired, item.getName(), requiredQty, alreadyAllocated));
            }
        }

        SupplyRequest request = SupplyRequest.builder()
                .supplyAlert(alert)
                .sourceHospital(sourceHospital)
                .destinationHospital(destinationHospital)
                .item(item)
                .requestedQuantity(dto.getQuantity())
                .status(SupplyRequest.RequestStatus.ACCEPTED)
                .build();

        request = supplyRequestRepository.save(request);

        // Update alert status to RESPONDED
        alert.setStatus(SupplyAlert.AlertStatus.RESPONDED);
        supplyAlertRepository.save(alert);

        log.info("[SUPPLY-CHAIN] SupplyRequest created: {} → {} | {} x {} (request id={})",
                sourceHospital.getName(), destinationHospital.getName(),
                dto.getQuantity(), item.getName(), request.getRequestId());

        return toRequestResponseDTO(request);
    }

    /**
     * Rejects a supply alert — the admin at Hospital B/C/D is declining to help.
     */
    @Transactional
    public SupplyAlertResponseDTO rejectAlert(Integer alertId) {
        SupplyAlert alert = supplyAlertRepository.findById(alertId)
                .orElseThrow(() -> new ResourceNotFoundException("Alert not found: " + alertId));
        alert.setStatus(SupplyAlert.AlertStatus.REJECTED);
        supplyAlertRepository.save(alert);
        return toAlertResponseDTO(alert);
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // DISPATCHES
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Creates a Dispatch for an accepted SupplyRequest.
     * Deducts source hospital inventory immediately at dispatch creation
     * to prevent over-allocation.
     *
     * Throws if source hospital has insufficient stock.
     */
    @Transactional
    public DispatchResponseDTO createDispatch(Integer requestId) {
        SupplyRequest request = supplyRequestRepository.findById(requestId)
                .orElseThrow(() -> new ResourceNotFoundException("SupplyRequest not found: " + requestId));

        if (request.getStatus() != SupplyRequest.RequestStatus.ACCEPTED) {
            throw new IllegalArgumentException(
                    "Cannot dispatch a request that is not in ACCEPTED status. Current: " + request.getStatus());
        }

        Hospital source = request.getSourceHospital();
        Hospital destination = request.getDestinationHospital();
        InventoryItem item = request.getItem();
        int qty = request.getRequestedQuantity();

        // ── Lock and check source inventory ────────────────────────────────────
        HospitalInventory sourceInventory = hospitalInventoryRepository
                .findByHospitalAndItemForUpdate(source.getHospitalId(), item.getItemId())
                .orElseThrow(() -> new IllegalArgumentException(
                        "Hospital '" + source.getName() + "' has no inventory record for item '" + item.getName() + "'."));

        if (sourceInventory.getQuantity() < qty) {
            throw new IllegalArgumentException(
                    String.format("Insufficient stock at '%s': requested %d but only %d available for '%s'.",
                            source.getName(), qty, sourceInventory.getQuantity(), item.getName()));
        }

        // ── Deduct source inventory ────────────────────────────────────────────
        sourceInventory.setQuantity(sourceInventory.getQuantity() - qty);
        hospitalInventoryRepository.save(sourceInventory);

        log.info("[SUPPLY-CHAIN] Inventory deducted at '{}': {} → {} (item='{}')",
                source.getName(), sourceInventory.getQuantity() + qty, sourceInventory.getQuantity(), item.getName());

        // ── Create dispatch ────────────────────────────────────────────────────
        Dispatch dispatch = Dispatch.builder()
                .supplyRequest(request)
                .sourceHospital(source)
                .destinationHospital(destination)
                .item(item)
                .quantity(qty)
                .status(Dispatch.DispatchStatus.DISPATCHED)
                .dispatchedAt(LocalDateTime.now())
                .build();
        dispatch = dispatchRepository.save(dispatch);

        // Update request status to FULFILLED
        request.setStatus(SupplyRequest.RequestStatus.FULFILLED);
        supplyRequestRepository.save(request);

        log.info("[SUPPLY-CHAIN] Dispatch created: {} → {} | {} x {} (dispatch id={})",
                source.getName(), destination.getName(), qty, item.getName(), dispatch.getDispatchId());

        return toDispatchResponseDTO(dispatch);
    }

    /**
     * Updates the status of a dispatch (e.g. IN_TRANSIT → DELIVERED → RECEIVED).
     * When status becomes RECEIVED, destination hospital inventory is increased.
     */
    @Transactional
    public DispatchResponseDTO updateDispatchStatus(Integer dispatchId, String newStatusStr) {
        Dispatch dispatch = dispatchRepository.findById(dispatchId)
                .orElseThrow(() -> new ResourceNotFoundException("Dispatch not found: " + dispatchId));

        Dispatch.DispatchStatus newStatus;
        try {
            newStatus = Dispatch.DispatchStatus.valueOf(newStatusStr.toUpperCase());
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException("Invalid dispatch status: " + newStatusStr +
                    ". Valid values: CREATED, DISPATCHED, IN_TRANSIT, DELIVERED, RECEIVED, CANCELLED");
        }

        Dispatch.DispatchStatus oldStatus = dispatch.getStatus();

        if (oldStatus == Dispatch.DispatchStatus.RECEIVED && newStatus != Dispatch.DispatchStatus.RECEIVED) {
            throw new IllegalArgumentException("Cannot change status of a dispatch that has already been RECEIVED.");
        }
        if (oldStatus == Dispatch.DispatchStatus.CANCELLED && newStatus != Dispatch.DispatchStatus.CANCELLED) {
            throw new IllegalArgumentException("Cannot change status of a CANCELLED dispatch.");
        }

        // ── Set timestamps based on status ─────────────────────────────────────
        switch (newStatus) {
            case DISPATCHED -> dispatch.setDispatchedAt(LocalDateTime.now());
            case DELIVERED -> dispatch.setDeliveredAt(LocalDateTime.now());
            case RECEIVED -> {
                // Prevent duplicate inventory crediting if update is repeated
                if (oldStatus != Dispatch.DispatchStatus.RECEIVED) {
                    dispatch.setReceivedAt(LocalDateTime.now());
                    // ── Credit destination hospital inventory ──────────────────────
                    creditDestinationInventory(dispatch);
                }
            }
            default -> { /* No timestamp for IN_TRANSIT or CANCELLED */ }
        }

        dispatch.setStatus(newStatus);
        dispatch = dispatchRepository.save(dispatch);

        log.info("[SUPPLY-CHAIN] Dispatch {} status: {} → {}", dispatchId, oldStatus, newStatus);

        return toDispatchResponseDTO(dispatch);
    }

    /**
     * Retrieves all dispatches originating from a hospital.
     */
    public List<DispatchResponseDTO> getDispatchesBySourceHospital(Integer hospitalId) {
        return dispatchRepository.findBySourceHospital_HospitalId(hospitalId)
                .stream()
                .map(this::toDispatchResponseDTO)
                .collect(Collectors.toList());
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // INVENTORY MANAGEMENT
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Returns all inventory for a hospital.
     */
    public HospitalInventoryResponseDTO getInventoryForHospital(Integer hospitalId) {
        Hospital hospital = hospitalRepo.findById(hospitalId)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital not found: " + hospitalId));

        List<HospitalInventory> inventoryList = hospitalInventoryRepository.findByHospital(hospital);

        List<InventoryStockDTO> stocks = inventoryList.stream()
                .sorted(java.util.Comparator.comparing(inv -> inv.getItem().getName(), String.CASE_INSENSITIVE_ORDER))
                .map(inv -> {
                    int total = inv.getQuantity();
                    int reserved = safeInt(supplyRequestRepository.sumReservedBySourceHospitalAndItem(
                            hospitalId, inv.getItem().getItemId(), RESERVED_STATUSES));
                    int unreserved = Math.max(0, total - reserved);
                    return InventoryStockDTO.builder()
                            .itemId(inv.getItem().getItemId())
                            .itemName(inv.getItem().getName())
                            .unit(inv.getItem().getUnit())
                            .availableQuantity(total)
                            .reservedQuantity(reserved)
                            .unreservedAvailableQuantity(unreserved)
                            .build();
                })
                .collect(Collectors.toList());

        return HospitalInventoryResponseDTO.builder()
                .hospitalId(hospitalId)
                .hospitalName(hospital.getName())
                .inventory(stocks)
                .retrievedAt(LocalDateTime.now())
                .build();
    }

    /**
     * Atomically adds newly procured stock to the specified hospital's inventory.
     * Existing (hospital_id, item_id) rows are incremented; missing rows are inserted.
     * Never modifies the global sc_inventory_items catalogue or another hospital's stock.
     */
    @Transactional
    public InventoryStockDTO addHospitalInventory(Integer hospitalId, Integer itemId, Integer quantityToAdd) {
        if (hospitalId == null) {
            throw new IllegalArgumentException("Hospital ID is required.");
        }
        if (itemId == null) {
            throw new IllegalArgumentException("Please select a valid inventory item.");
        }
        if (quantityToAdd == null || quantityToAdd <= 0) {
            throw new IllegalArgumentException("Quantity received must be a positive whole number.");
        }

        if (!hospitalRepo.existsById(hospitalId)) {
            throw new ResourceNotFoundException("Hospital not found: " + hospitalId);
        }

        InventoryItem item = inventoryItemRepository.findById(itemId)
                .orElseThrow(() -> new ResourceNotFoundException("Inventory item not found: " + itemId));

        hospitalInventoryRepository.upsertAddQuantity(hospitalId, itemId, quantityToAdd);

        HospitalInventory updated = hospitalInventoryRepository
                .findByHospital_HospitalIdAndItem_ItemId(hospitalId, itemId)
                .orElseThrow(() -> new IllegalStateException("Failed to retrieve updated inventory record."));

        int total = updated.getQuantity();
        int reserved = safeInt(supplyRequestRepository.sumReservedBySourceHospitalAndItem(
                hospitalId, itemId, RESERVED_STATUSES));
        int unreserved = Math.max(0, total - reserved);

        log.info("[SUPPLY-CHAIN] Procured stock added: hospitalId={}, item='{}' (+{}) → new total={}",
                hospitalId, item.getName(), quantityToAdd, total);

        return InventoryStockDTO.builder()
                .itemId(item.getItemId())
                .itemName(item.getName())
                .unit(item.getUnit())
                .availableQuantity(total)
                .reservedQuantity(reserved)
                .unreservedAvailableQuantity(unreserved)
                .build();
    }

    /**
     * Sets (creates or updates) the stock quantity for a hospital + item pair.
     * Used by administrators to seed or correct inventory data.
     *
     * Enforces: quantity >= 0.
     */
    @Transactional
    public InventoryStockDTO upsertInventory(InventoryUpdateDTO dto) {
        if (dto.getQuantity() == null || dto.getQuantity() < 0) {
            throw new IllegalArgumentException("Inventory quantity must be >= 0.");
        }

        Hospital hospital = hospitalRepo.findById(dto.getHospitalId())
                .orElseThrow(() -> new ResourceNotFoundException("Hospital not found: " + dto.getHospitalId()));

        InventoryItem item = inventoryItemRepository.findById(dto.getItemId())
                .orElseThrow(() -> new ResourceNotFoundException("InventoryItem not found: " + dto.getItemId()));

        HospitalInventory inventory = hospitalInventoryRepository
                .findByHospitalAndItem(hospital, item)
                .orElseGet(() -> HospitalInventory.builder()
                        .hospital(hospital)
                        .item(item)
                        .quantity(0)
                        .build());

        inventory.setQuantity(dto.getQuantity());
        inventory = hospitalInventoryRepository.save(inventory);

        return InventoryStockDTO.builder()
                .itemId(item.getItemId())
                .itemName(item.getName())
                .unit(item.getUnit())
                .availableQuantity(inventory.getQuantity())
                .build();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // SUPPLY REQUESTS QUERIES
    // ═══════════════════════════════════════════════════════════════════════════

    public List<SupplyRequestResponseDTO> getRequestsBySourceHospital(Integer hospitalId) {
        return supplyRequestRepository.findBySourceHospital_HospitalId(hospitalId)
                .stream()
                .map(this::toRequestResponseDTO)
                .collect(Collectors.toList());
    }

    public List<SupplyRequestResponseDTO> getRequestsByDestinationHospital(Integer hospitalId) {
        return supplyRequestRepository.findByDestinationHospital_HospitalId(hospitalId)
                .stream()
                .map(this::toRequestResponseDTO)
                .collect(Collectors.toList());
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // OUTBREAK REPORT QUERIES
    // ═══════════════════════════════════════════════════════════════════════════

    public List<OutbreakReport> getAllOutbreakReports() {
        return outbreakReportRepository.findAll();
    }

    public List<OutbreakReport> getOutbreakReportsForHospital(Integer hospitalId) {
        return outbreakReportRepository.findByHospital_HospitalIdOrderByCreatedAtDesc(hospitalId);
    }

    public List<OutbreakReport> getActiveOutbreaks() {
        return outbreakReportRepository.findByOutbreakDetectedTrue();
    }

    // ═══════════════════════════════════════════════════════════════════════════
    // PRIVATE HELPERS
    // ═══════════════════════════════════════════════════════════════════════════

    /**
     * Credits the destination hospital's inventory when a dispatch is RECEIVED.
     * Called inside an existing @Transactional context.
     */
    private void creditDestinationInventory(Dispatch dispatch) {
        Hospital destination = dispatch.getDestinationHospital();
        InventoryItem item = dispatch.getItem();
        int qty = dispatch.getQuantity();

        HospitalInventory destInventory = hospitalInventoryRepository
                .findByHospitalAndItemForUpdate(destination.getHospitalId(), item.getItemId())
                .orElseGet(() -> {
                    log.info("[SUPPLY-CHAIN] Creating new inventory record for '{}' at '{}'",
                            item.getName(), destination.getName());
                    return HospitalInventory.builder()
                            .hospital(destination)
                            .item(item)
                            .quantity(0)
                            .build();
                });

        int previousQty = destInventory.getQuantity();
        destInventory.setQuantity(previousQty + qty);
        hospitalInventoryRepository.save(destInventory);

        log.info("[SUPPLY-CHAIN] Inventory credited at '{}': {} → {} (item='{}')",
                destination.getName(), previousQty, destInventory.getQuantity(), item.getName());
    }

    // ── DTO Mappers ──────────────────────────────────────────────────────────

    private SupplyAlertResponseDTO toAlertResponseDTO(SupplyAlert alert) {
        OutbreakReport report = alert.getOutbreakReport();
        Disease disease = report.getDisease();
        Hospital affectedHospital = report.getHospital();
        Hospital receivingHospital = alert.getReceivingHospital();

        // Requirements for this disease queried via repository for reliability
        List<DiseaseRequirement> diseaseReqs = diseaseRequirementRepository
                .findByDisease_DiseaseId(disease.getDiseaseId());

        List<RequirementDTO> requirements = new ArrayList<>();
        List<InventoryStockDTO> currentInventory = new ArrayList<>();

        for (DiseaseRequirement req : diseaseReqs) {
            Integer itemId = req.getItem().getItemId();
            int suggestedQty = req.calculateSuggestedQuantity(report.getReportedCases());
            int available = hospitalInventoryRepository
                    .findByHospital_HospitalIdAndItem_ItemId(receivingHospital.getHospitalId(), itemId)
                    .map(HospitalInventory::getQuantity)
                    .orElse(0);

            int reserved = safeInt(supplyRequestRepository.sumReservedBySourceHospitalAndItem(
                    receivingHospital.getHospitalId(), itemId, RESERVED_STATUSES));
            int unreservedAvailable = Math.max(0, available - reserved);

            int allocated = safeInt(supplyRequestRepository.sumAllocatedByReportAndItem(
                    report.getReportId(), itemId, ALLOCATED_STATUSES));
            int remaining = Math.max(0, suggestedQty - allocated);
            int shortage = Math.max(0, remaining - unreservedAvailable);

            requirements.add(RequirementDTO.builder()
                    .itemId(itemId)
                    .itemName(req.getItem().getName())
                    .unit(req.getItem().getUnit())
                    .suggestedQuantity(suggestedQty)
                    .availableQuantity(available)
                    .shortageQuantity(shortage)
                    .allocatedQuantity(allocated)
                    .remainingQuantity(remaining)
                    .reservedQuantity(reserved)
                    .unreservedAvailableQuantity(unreservedAvailable)
                    .quantityMode(req.getQuantityMode())
                    .planningNote(req.getPlanningNote())
                    .build());

            currentInventory.add(InventoryStockDTO.builder()
                    .itemId(itemId)
                    .itemName(req.getItem().getName())
                    .unit(req.getItem().getUnit())
                    .availableQuantity(available)
                    .reservedQuantity(reserved)
                    .unreservedAvailableQuantity(unreservedAvailable)
                    .build());
        }

        return SupplyAlertResponseDTO.builder()
                .alertId(alert.getAlertId())
                .status(alert.getStatus())
                .createdAt(alert.getCreatedAt())
                .reportId(report.getReportId())
                .affectedHospitalName(affectedHospital.getName())
                .affectedHospitalId(affectedHospital.getHospitalId())
                .diseaseName(disease.getName())
                .diseaseId(disease.getDiseaseId())
                .reportedCases(report.getReportedCases())
                .receivingHospitalName(receivingHospital.getName())
                .receivingHospitalId(receivingHospital.getHospitalId())
                .requirements(requirements)
                .currentInventory(currentInventory)
                .build();
    }

    private static int safeInt(Integer value) {
        return value != null ? value : 0;
    }

    private SupplyRequestResponseDTO toRequestResponseDTO(SupplyRequest request) {
        return SupplyRequestResponseDTO.builder()
                .requestId(request.getRequestId())
                .alertId(request.getSupplyAlert().getAlertId())
                .sourceHospitalName(request.getSourceHospital().getName())
                .sourceHospitalId(request.getSourceHospital().getHospitalId())
                .destinationHospitalName(request.getDestinationHospital().getName())
                .destinationHospitalId(request.getDestinationHospital().getHospitalId())
                .itemName(request.getItem().getName())
                .itemId(request.getItem().getItemId())
                .requestedQuantity(request.getRequestedQuantity())
                .status(request.getStatus())
                .createdAt(request.getCreatedAt())
                .build();
    }

    private DispatchResponseDTO toDispatchResponseDTO(Dispatch dispatch) {
        return DispatchResponseDTO.builder()
                .dispatchId(dispatch.getDispatchId())
                .requestId(dispatch.getSupplyRequest().getRequestId())
                .sourceHospitalName(dispatch.getSourceHospital().getName())
                .sourceHospitalId(dispatch.getSourceHospital().getHospitalId())
                .destinationHospitalName(dispatch.getDestinationHospital().getName())
                .destinationHospitalId(dispatch.getDestinationHospital().getHospitalId())
                .itemName(dispatch.getItem().getName())
                .itemId(dispatch.getItem().getItemId())
                .quantity(dispatch.getQuantity())
                .status(dispatch.getStatus())
                .createdAt(dispatch.getCreatedAt())
                .dispatchedAt(dispatch.getDispatchedAt())
                .deliveredAt(dispatch.getDeliveredAt())
                .receivedAt(dispatch.getReceivedAt())
                .build();
    }
}
