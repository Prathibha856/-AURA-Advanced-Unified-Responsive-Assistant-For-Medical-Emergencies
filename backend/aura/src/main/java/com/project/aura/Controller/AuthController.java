package com.project.aura.Controller;

import com.project.aura.DTO.AuthResponse;
import com.project.aura.DTO.HospitalAdminRegisterRequest;
import com.project.aura.DTO.LoginRequest;
import com.project.aura.DTO.RegisterRequest;
import com.project.aura.DTO.RegisterResponse;
import com.project.aura.Service.RegisterService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    @Autowired
    private RegisterService registerService;

    /**
     * POST /api/auth/register
     * Generic public registration — strictly limited to PATIENT accounts.
     * Privileged roles (HOSPITAL_ADMIN, SUPPLY_ADMIN) are rejected server-side.
     */
    @PostMapping("/register")
    public ResponseEntity<RegisterResponse> newRegister(@RequestBody RegisterRequest registerRequest) {
        registerService.newRegister(registerRequest);
        return ResponseEntity.ok(
            new RegisterResponse("Registration successful, login again to access dashboard")
        );
    }

    /**
     * POST /api/auth/register/hospital-admin
     * Dedicated Hospital Admin registration.
     * Body: { "username": "...", "email": "...", "password": "...", "hospitalId": 5 }
     * Role is always assigned server-side as HOSPITAL_ADMIN.
     */
    @PostMapping("/register/hospital-admin")
    public ResponseEntity<RegisterResponse> registerHospitalAdmin(
            @RequestBody HospitalAdminRegisterRequest request) {
        registerService.registerHospitalAdmin(request);
        return ResponseEntity.status(HttpStatus.CREATED).body(
            new RegisterResponse("Registration successful, login again to access dashboard")
        );
    }

    /**
     * POST /api/auth/login
     * Body: { "principal": "username_or_email", "password": "..." }
     * Returns: { "token": "...", "tokenType": "Bearer", "userId": ..., "role": "...", "hospitalId": ... }
     */
    @PostMapping("/login")
    public ResponseEntity<AuthResponse> login(@RequestBody LoginRequest loginRequest) {
        AuthResponse response = registerService.verify(loginRequest);
        return ResponseEntity.ok(response);
    }
}
