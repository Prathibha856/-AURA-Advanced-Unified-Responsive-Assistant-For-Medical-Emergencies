package com.project.aura.SupplyChain.Repository;

import com.project.aura.SupplyChain.Entity.SupplyRequest;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface SupplyRequestRepository extends JpaRepository<SupplyRequest, Integer> {

    List<SupplyRequest> findBySourceHospital_HospitalId(Integer hospitalId);

    List<SupplyRequest> findByDestinationHospital_HospitalId(Integer hospitalId);

    List<SupplyRequest> findBySupplyAlert_AlertId(Integer alertId);

    /**
     * Sum of quantities already allocated (e.g. PENDING, ACCEPTED, FULFILLED)
     * across ALL supplying hospitals for a specific outbreak report + item.
     */
    @Query("""
            SELECT COALESCE(SUM(sr.requestedQuantity), 0)
            FROM SupplyRequest sr
            WHERE sr.supplyAlert.outbreakReport.reportId = :reportId
              AND sr.item.itemId = :itemId
              AND sr.status IN :statuses
            """)
    Integer sumAllocatedByReportAndItem(
            @Param("reportId") Integer reportId,
            @Param("itemId") Integer itemId,
            @Param("statuses") Collection<SupplyRequest.RequestStatus> statuses);

    /**
     * Sum of quantities reserved (not yet dispatched/deducted from inventory)
     * at a specific supplying hospital for an item.
     */
    @Query("""
            SELECT COALESCE(SUM(sr.requestedQuantity), 0)
            FROM SupplyRequest sr
            WHERE sr.sourceHospital.hospitalId = :sourceHospitalId
              AND sr.item.itemId = :itemId
              AND sr.status IN :statuses
            """)
    Integer sumReservedBySourceHospitalAndItem(
            @Param("sourceHospitalId") Integer sourceHospitalId,
            @Param("itemId") Integer itemId,
            @Param("statuses") Collection<SupplyRequest.RequestStatus> statuses);
}
