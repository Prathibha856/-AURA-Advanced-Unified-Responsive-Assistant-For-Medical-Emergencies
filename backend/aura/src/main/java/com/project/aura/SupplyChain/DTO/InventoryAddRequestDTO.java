package com.project.aura.SupplyChain.DTO;

import lombok.*;

import java.math.BigDecimal;

/**
 * Request DTO for a HOSPITAL_ADMIN adding newly procured stock to their own hospital.
 * hospitalId is intentionally omitted and always derived server-side from the
 * authenticated user's users.hospital_id.
 * quantity uses BigDecimal so decimal values (e.g. 12.5) are explicitly rejected
 * instead of being silently truncated to an integer.
 */
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class InventoryAddRequestDTO {
    private Integer itemId;
    private BigDecimal quantity;
}
