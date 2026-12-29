package com.project.aura.SupplyChain.Controller;

import com.project.aura.Entity.Users;
import com.project.aura.Repository.UserRepo;
import com.project.aura.SupplyChain.DTO.OutbreakReportRequestDTO;
import com.project.aura.SupplyChain.DTO.OutbreakReportResponseDTO;
import com.project.aura.SupplyChain.Entity.OutbreakReport;
import com.project.aura.SupplyChain.Service.RuleBasedOutbreakService;
import com.project.aura.SupplyChain.Service.SupplyChainService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map;

/**
 * Outbreak Report Controller
 *
 * Endpoint: POST /api/supply/outbreak
 *   - HOSPITAL_ADMIN submits case counts (hospitalId is always derived server-side from users.hospital_id)
 *   - The rule-based engine evaluates and creates alerts if threshold is reached
 *
 * Endpoint: GET /api/supply/outbreaks/my-hospital
 *   - Lists outbreak reports belonging to the authenticated HOSPITAL_ADMIN's hospital
 *
 * Endpoint: GET /api/supply/outbreaks
 *   - Lists all outbreak reports (hospital admins and supply admins)
 */
@RestController
@RequestMapping("/api/supply")
public class OutbreakController {

    private final RuleBasedOutbreakService ruleBasedOutbreakService;
    private final SupplyChainService supplyChainService;
    private final UserRepo userRepo;

    public OutbreakController(RuleBasedOutbreakService ruleBasedOutbreakService,
                               SupplyChainService supplyChainService,
                               UserRepo userRepo) {
        this.ruleBasedOutbreakService = ruleBasedOutbreakService;
        this.supplyChainService = supplyChainService;
        this.userRepo = userRepo;
    }

    /**
     * POST /api/supply/outbreak
     * For HOSPITAL_ADMIN callers, hospitalId is always resolved from the authenticated
     * user's users.hospital_id; supplying a different hospitalId is rejected with 403.
     */
    @PostMapping("/outbreak")
    @PreAuthorize("hasAnyAuthority('HOSPITAL_ADMIN', 'SUPPLY_ADMIN')")
    public ResponseEntity<OutbreakReportResponseDTO> reportOutbreak(
            @RequestBody OutbreakReportRequestDTO dto,
            Authentication authentication) {
        if (authentication != null) {
            Users currentUser = resolveAuthenticatedUser(authentication);
            if (currentUser.getRole() == Users.Role.HOSPITAL_ADMIN) {
                Integer ownHospitalId = currentUser.getHospitalId();
                if (ownHospitalId == null) {
                    throw new ResponseStatusException(
                            HttpStatus.FORBIDDEN,
                            "Your Hospital Admin account is not associated with any hospital."
                    );
                }
                if (dto.getHospitalId() != null && !dto.getHospitalId().equals(ownHospitalId)) {
                    throw new ResponseStatusException(
                            HttpStatus.FORBIDDEN,
                            "You can only submit disease reports for your own hospital."
                    );
                }
                dto.setHospitalId(ownHospitalId);
            }
        }

        OutbreakReportResponseDTO response = ruleBasedOutbreakService.processOutbreakReport(dto);
        HttpStatus status = response.getOutbreakDetected() ? HttpStatus.CREATED : HttpStatus.OK;
        return ResponseEntity.status(status).body(response);
    }

    /**
     * GET /api/supply/outbreaks/my-hospital
     * Returns outbreak reports submitted for the authenticated HOSPITAL_ADMIN's hospital,
     * ordered newest first.
     */
    @GetMapping("/outbreaks/my-hospital")
    @PreAuthorize("hasAuthority('HOSPITAL_ADMIN')")
    public ResponseEntity<List<OutbreakReport>> getMyHospitalOutbreaks(Authentication authentication) {
        Users currentUser = resolveAuthenticatedUser(authentication);
        Integer hospitalId = currentUser.getHospitalId();
        if (hospitalId == null) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Your Hospital Admin account is not associated with any hospital."
            );
        }
        return ResponseEntity.ok(supplyChainService.getOutbreakReportsForHospital(hospitalId));
    }

    /**
     * GET /api/supply/outbreaks
     * Returns all outbreak reports.
     */
    @GetMapping("/outbreaks")
    @PreAuthorize("hasAnyAuthority('HOSPITAL_ADMIN', 'SUPPLY_ADMIN')")
    public ResponseEntity<List<OutbreakReport>> getAllOutbreaks() {
        return ResponseEntity.ok(supplyChainService.getAllOutbreakReports());
    }

    /**
     * GET /api/supply/outbreaks/active
     * Returns only reports where outbreakDetected = true.
     */
    @GetMapping("/outbreaks/active")
    @PreAuthorize("hasAnyAuthority('HOSPITAL_ADMIN', 'SUPPLY_ADMIN')")
    public ResponseEntity<List<OutbreakReport>> getActiveOutbreaks() {
        return ResponseEntity.ok(supplyChainService.getActiveOutbreaks());
    }

    /**
     * GET /api/supply/outbreak/threshold
     * Returns the currently configured outbreak threshold (useful for debugging/display).
     */
    @GetMapping("/outbreak/threshold")
    @PreAuthorize("hasAnyAuthority('HOSPITAL_ADMIN', 'SUPPLY_ADMIN')")
    public ResponseEntity<Map<String, Integer>> getThreshold() {
        return ResponseEntity.ok(Map.of("threshold", ruleBasedOutbreakService.getOutbreakThreshold()));
    }

    private Users resolveAuthenticatedUser(Authentication authentication) {
        String principal = authentication.getName();
        Users user = userRepo.findByUsername(principal);
        if (user == null) {
            user = userRepo.findByUserEmail(principal)
                    .orElseThrow(() -> new ResponseStatusException(
                            HttpStatus.UNAUTHORIZED, "Authenticated user not found."));
        }
        return user;
    }
}
