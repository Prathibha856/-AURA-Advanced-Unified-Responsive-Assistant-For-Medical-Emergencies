package com.project.aura.SupplyChain.Entity;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import lombok.*;

/**
 * Maps a Disease to a required InventoryItem with a suggested quantity.
 * Example: Dengue → IV Fluids (100 units), Paracetamol (50 units)
 */
@Entity
@Table(name = "sc_disease_requirements")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@JsonIgnoreProperties({"hibernateLazyInitializer", "handler"})
public class DiseaseRequirement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Column(name = "requirement_id")
    private Integer requirementId;

    @JsonIgnore
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "disease_id", nullable = false)
    private Disease disease;

    @JsonProperty("diseaseId")
    public Integer getDiseaseId() {
        if (disease == null) {
            return null;
        }
        try {
            return disease.getDiseaseId();
        } catch (Exception e) {
            return null;
        }
    }

    @ManyToOne(fetch = FetchType.EAGER)
    @JoinColumn(name = "item_id", nullable = false)
    private InventoryItem item;

    /**
     * Suggested baseline quantity to have on hand per outbreak event.
     * Used directly when quantityMode is FIXED, or as fallback when reportedCases is unavailable.
     */
    @Column(name = "suggested_quantity", nullable = false)
    private Integer suggestedQuantity;

    /**
     * Quantity calculation rule: FIXED (use suggestedQuantity) or
     * PER_CASE (max(minQuantity, ceil(reportedCases * perCaseFactor))).
     */
    @Column(name = "quantity_mode", nullable = false, length = 20)
    @Builder.Default
    private String quantityMode = "FIXED";

    @Column(name = "per_case_factor", nullable = false)
    @Builder.Default
    private Double perCaseFactor = 0.0;

    @Column(name = "min_quantity", nullable = false)
    @Builder.Default
    private Integer minQuantity = 0;

    @Column(name = "planning_note", length = 500)
    private String planningNote;

    /**
     * Calculates the suggested supply quantity for a specific outbreak report using
     * this requirement's database-configured planning rule.
     */
    public int calculateSuggestedQuantity(Integer reportedCases) {
        if ("PER_CASE".equalsIgnoreCase(quantityMode)
                && reportedCases != null && reportedCases > 0
                && perCaseFactor != null && perCaseFactor > 0) {
            int scaled = (int) Math.ceil(reportedCases * perCaseFactor);
            int floor = minQuantity != null ? minQuantity : 0;
            return Math.max(floor, scaled);
        }
        return suggestedQuantity != null ? suggestedQuantity : 0;
    }
}
