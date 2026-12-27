package com.project.aura.Service;

import com.project.aura.DTO.AuthResponse;
import com.project.aura.DTO.HospitalAdminRegisterRequest;
import com.project.aura.DTO.LoginRequest;
import com.project.aura.DTO.RegisterRequest;
import com.project.aura.Entity.Hospital;
import com.project.aura.Entity.Users;
import com.project.aura.Exception.DuplicateResourceException;
import com.project.aura.Exception.ResourceNotFoundException;
import com.project.aura.Repository.HospitalRepo;
import com.project.aura.Repository.UserRepo;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

@Service
public class RegisterService {

    @Autowired
    private UserRepo userRepo;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Autowired
    private AuthenticationManager authenticationManager;

    @Autowired
    private JwtService jwtService;

    @Autowired
    private HospitalRepo hospitalRepo;

    // ────────────────────────────────────────────────────────────────────────────
    // Registration (Public — PATIENT only)
    // ────────────────────────────────────────────────────────────────────────────

    @Transactional
    public Users newRegister(RegisterRequest registerRequest) {
        if (registerRequest.getRole() != null && registerRequest.getRole() != Users.Role.PATIENT) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Public registration is restricted to PATIENT accounts. Hospital Admins must use the dedicated Hospital Admin registration endpoint."
            );
        }

        String username = normalizeRequired(registerRequest.getUsername(), "Username is required.");
        String email = normalizeRequired(registerRequest.getEmail(), "Email is required.");
        String password = registerRequest.getPassword();
        validateCredentials(username, email, password);

        if (userRepo.existsByUserEmail(email)) {
            throw new DuplicateResourceException("Email is already in use!");
        }
        if (userRepo.existsByUsername(username)) {
            throw new DuplicateResourceException("Username is already taken!");
        }

        Users users = new Users();
        users.setUsername(username);
        users.setUserEmail(email);
        users.setPassword(passwordEncoder.encode(password));
        // Always assign PATIENT role server-side on the generic public endpoint
        users.setRole(Users.Role.PATIENT);
        users.setHospital(null);

        return userRepo.save(users);
    }

    // ────────────────────────────────────────────────────────────────────────────
    // Dedicated Hospital Admin Registration (transactional)
    // ────────────────────────────────────────────────────────────────────────────

    @Transactional
    public Users registerHospitalAdmin(HospitalAdminRegisterRequest request) {
        String username = normalizeRequired(request.getUsername(), "Username is required.");
        String email = normalizeRequired(request.getEmail(), "Official hospital email is required.");
        String password = request.getPassword();
        validateCredentials(username, email, password);

        if (request.getHospitalId() == null) {
            throw new IllegalArgumentException("Please select a hospital.");
        }

        // Verify selected hospital exists in PostgreSQL
        Hospital hospital = hospitalRepo.findById(request.getHospitalId())
                .orElseThrow(() -> new ResourceNotFoundException("Selected hospital not found."));

        // Prevent duplicate accounts
        if (userRepo.existsByUserEmail(email)) {
            throw new DuplicateResourceException("Email is already in use!");
        }
        if (userRepo.existsByUsername(username)) {
            throw new DuplicateResourceException("Username is already taken!");
        }

        // Create user and associate with the selected hospital in one transaction.
        // Role is always assigned server-side as HOSPITAL_ADMIN.
        Users adminUser = new Users();
        adminUser.setUsername(username);
        adminUser.setUserEmail(email);
        adminUser.setPassword(passwordEncoder.encode(password));
        adminUser.setRole(Users.Role.HOSPITAL_ADMIN);
        adminUser.setHospital(hospital);

        return userRepo.save(adminUser);
    }

    private String normalizeRequired(String value, String message) {
        if (value == null || value.trim().isEmpty()) {
            throw new IllegalArgumentException(message);
        }
        return value.trim();
    }

    private void validateCredentials(String username, String email, String password) {
        if (username.length() < 3 || username.length() > 20 || username.contains(" ")) {
            throw new IllegalArgumentException("Username must be 3-20 characters long with no spaces.");
        }
        if (!email.matches("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$")) {
            throw new IllegalArgumentException("Please enter a valid email address.");
        }
        if (password == null || password.length() < 6) {
            throw new IllegalArgumentException("Password must be at least 6 characters long.");
        }
    }

    // ────────────────────────────────────────────────────────────────────────────
    // Login — returns JWT token wrapped in AuthResponse
    // ────────────────────────────────────────────────────────────────────────────

    public AuthResponse verify(LoginRequest loginRequest) {

        // Authenticate using principal (username or email) + password
        Authentication authentication = authenticationManager.authenticate(
                new UsernamePasswordAuthenticationToken(
                        loginRequest.getPrincipal(),
                        loginRequest.getPassword()
                )
        );

        if (!authentication.isAuthenticated()) {
            throw new RuntimeException("Authentication failed");
        }

        // Resolve the actual user entity
        Users user = userRepo.findByUsername(loginRequest.getPrincipal());
        if (user == null) {
            user = userRepo.findByUserEmail(loginRequest.getPrincipal()).orElseThrow(
                    () -> new RuntimeException("User not found after authentication"));
        }

        String token = jwtService.generateToken(authentication.getName());

        return AuthResponse.builder()
                .token(token)
                .tokenType("Bearer")
                .userId(user.getUserid())
                .username(user.getUsername())
                .email(user.getUserEmail())
                .role(user.getRole())
                .hospitalId(user.getHospitalId())
                .build();
    }
}
