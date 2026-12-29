package com.project.aura.SupplyChain.Repository;

import com.project.aura.SupplyChain.Entity.OutbreakReport;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface OutbreakReportRepository extends JpaRepository<OutbreakReport, Integer> {

    List<OutbreakReport> findByHospital_HospitalId(Integer hospitalId);

    List<OutbreakReport> findByHospital_HospitalIdOrderByCreatedAtDesc(Integer hospitalId);

    List<OutbreakReport> findByOutbreakDetectedTrue();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM OutbreakReport r WHERE r.reportId = :reportId")
    Optional<OutbreakReport> findByIdForUpdate(@Param("reportId") Integer reportId);
}
