package com.project.aura.DTO;

import lombok.Getter;
import lombok.Setter;

/**
 * Request DTO for dedicated Hospital Admin registration.
 * Role is intentionally omitted and always assigned server-side as HOSPITAL_ADMIN.
 */
@Getter
@Setter
public class HospitalAdminRegisterRequest {

    private String username;
    private String email;
    private String password;
    private Integer hospitalId;
}
