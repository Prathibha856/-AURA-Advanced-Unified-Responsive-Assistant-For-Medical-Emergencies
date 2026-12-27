package com.project.aura.DTO;

import lombok.*;

/**
 * Minimal public hospital projection for the Hospital Admin registration dropdown.
 * Exposes only the hospital identifier and display name.
 */
@Getter
@Setter
@AllArgsConstructor
@NoArgsConstructor
@Builder
public class HospitalOptionDTO {

    private Integer hospitalId;
    private String name;
}
