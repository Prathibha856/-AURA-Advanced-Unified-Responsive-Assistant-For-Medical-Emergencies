package com.project.aura.SupplyChain.Repository;

import com.project.aura.Entity.Hospital;
import com.project.aura.SupplyChain.Entity.HospitalInventory;
import com.project.aura.SupplyChain.Entity.InventoryItem;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface HospitalInventoryRepository extends JpaRepository<HospitalInventory, Integer> {

    List<HospitalInventory> findByHospital(Hospital hospital);

    List<HospitalInventory> findByHospital_HospitalId(Integer hospitalId);

    Optional<HospitalInventory> findByHospitalAndItem(Hospital hospital, InventoryItem item);

    Optional<HospitalInventory> findByHospital_HospitalIdAndItem_ItemId(Integer hospitalId, Integer itemId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT hi FROM HospitalInventory hi WHERE hi.hospital.hospitalId = :hospitalId AND hi.item.itemId = :itemId")
    Optional<HospitalInventory> findByHospitalAndItemForUpdate(
            @Param("hospitalId") Integer hospitalId,
            @Param("itemId") Integer itemId);

    /**
     * Atomically inserts a new hospital inventory row or increments the existing
     * row's quantity in PostgreSQL, eliminating lost updates and duplicate-key
     * races even under concurrent first-time inserts.
     */
    @Modifying(flushAutomatically = true, clearAutomatically = true)
    @Query(value = """
            INSERT INTO sc_hospital_inventory (hospital_id, item_id, quantity)
            VALUES (:hospitalId, :itemId, :delta)
            ON CONFLICT (hospital_id, item_id)
            DO UPDATE SET quantity = sc_hospital_inventory.quantity + EXCLUDED.quantity
            """, nativeQuery = true)
    int upsertAddQuantity(
            @Param("hospitalId") Integer hospitalId,
            @Param("itemId") Integer itemId,
            @Param("delta") Integer delta);
}
