package com.project.aura;

import com.project.aura.DTO.HospitalAdminRegisterRequest;
import com.project.aura.DTO.HospitalDTO;
import com.project.aura.DTO.HospitalOptionDTO;
import com.project.aura.DTO.RegisterRequest;
import com.project.aura.Entity.Hospital;
import com.project.aura.Entity.Users;
import com.project.aura.Exception.DuplicateResourceException;
import com.project.aura.Exception.ResourceNotFoundException;
import com.project.aura.Repository.HospitalRepo;
import com.project.aura.Repository.UserRepo;
import com.project.aura.Service.HospitalService;
import com.project.aura.Service.RegisterService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@Transactional
class HospitalAdminRegistrationTest {

    private static final int SWATHI_HOSPITAL_ID = 5;
    private static final int RANJAN_HOSPITAL_ID = 7;

    @Autowired
    private RegisterService registerService;

    @Autowired
    private HospitalService hospitalService;

    @Autowired
    private HospitalRepo hospitalRepo;

    @Autowired
    private UserRepo userRepo;

    @Autowired
    private JdbcTemplate jdbcTemplate;

    private HospitalAdminRegisterRequest request(String username, String email, Integer hospitalId) {
        HospitalAdminRegisterRequest req = new HospitalAdminRegisterRequest();
        req.setUsername(username);
        req.setEmail(email);
        req.setPassword("password123");
        req.setHospitalId(hospitalId);
        return req;
    }

    @Test
    void test1_2_3_multipleAdminsSameHospitalAndSeparateHospital() {
        // Test 1: Register first user for Swathi Hospital (ID 5)
        Users user1 = registerService.registerHospitalAdmin(
                request("swathitest1", "swathitest1@aura.test", SWATHI_HOSPITAL_ID));
        assertEquals(Users.Role.HOSPITAL_ADMIN, user1.getRole());
        assertEquals(SWATHI_HOSPITAL_ID, user1.getHospitalId());

        // Test 2: Register second user for Swathi Hospital (ID 5)
        Users user2 = registerService.registerHospitalAdmin(
                request("swathitest2", "swathitest2@aura.test", SWATHI_HOSPITAL_ID));
        assertEquals(Users.Role.HOSPITAL_ADMIN, user2.getRole());
        assertEquals(SWATHI_HOSPITAL_ID, user2.getHospitalId());

        // Both new users share Swathi Hospital (ID 5) along with existing migrated admin (vathsa)
        List<Users> swathiAdmins = userRepo.findByHospital_HospitalIdOrderByUseridAsc(SWATHI_HOSPITAL_ID);
        assertTrue(swathiAdmins.stream().anyMatch(u -> u.getUserid().equals(user1.getUserid())));
        assertTrue(swathiAdmins.stream().anyMatch(u -> u.getUserid().equals(user2.getUserid())));
        assertTrue(swathiAdmins.size() >= 2);

        // Existing lookup compatibility works for both admins
        assertEquals(SWATHI_HOSPITAL_ID,
                hospitalService.getHospitalByAdminUserId(user1.getUserid()).getHospitalId());
        assertEquals(SWATHI_HOSPITAL_ID,
                hospitalService.getHospitalByAdminUserId(user2.getUserid()).getHospitalId());

        // Test 3: Register user for Ranjan Hospital (ID 7) without affecting Swathi Hospital users
        Users user3 = registerService.registerHospitalAdmin(
                request("ranjantest1", "ranjantest1@aura.test", RANJAN_HOSPITAL_ID));
        assertEquals(Users.Role.HOSPITAL_ADMIN, user3.getRole());
        assertEquals(RANJAN_HOSPITAL_ID, user3.getHospitalId());

        // Re-verify previous users still point strictly to Swathi Hospital (ID 5)
        assertEquals(SWATHI_HOSPITAL_ID, userRepo.findById(user1.getUserid()).orElseThrow().getHospitalId());
        assertEquals(SWATHI_HOSPITAL_ID, userRepo.findById(user2.getUserid()).orElseThrow().getHospitalId());
        assertEquals(RANJAN_HOSPITAL_ID,
                hospitalService.getHospitalByAdminUserId(user3.getUserid()).getHospitalId());
    }

    @Test
    void test4_invalidHospitalIdFails() {
        assertThrows(ResourceNotFoundException.class, () ->
                registerService.registerHospitalAdmin(
                        request("invalidhosp", "invalidhosp@aura.test", 999999)));
        assertFalse(userRepo.existsByUserEmail("invalidhosp@aura.test"));
    }

    @Test
    void test5_missingHospitalIdFails() {
        assertThrows(IllegalArgumentException.class, () ->
                registerService.registerHospitalAdmin(
                        request("nohospital", "nohospital@aura.test", null)));
        assertFalse(userRepo.existsByUserEmail("nohospital@aura.test"));
    }

    @Test
    void test6_duplicateEmailRejected() {
        registerService.registerHospitalAdmin(
                request("duptest1", "duplicate@aura.test", SWATHI_HOSPITAL_ID));

        assertThrows(DuplicateResourceException.class, () ->
                registerService.registerHospitalAdmin(
                        request("duptest2", "duplicate@aura.test", RANJAN_HOSPITAL_ID)));
    }

    @Test
    void singleAdminCannotBelongToMultipleHospitals() {
        Users admin = registerService.registerHospitalAdmin(
                request("onehospital", "onehospital@aura.test", SWATHI_HOSPITAL_ID));

        Hospital ranjan = hospitalRepo.findById(RANJAN_HOSPITAL_ID).orElseThrow();
        HospitalDTO updateDto = HospitalDTO.builder()
                .name(ranjan.getName())
                .address(ranjan.getAddress())
                .latitude(ranjan.getLatitude())
                .longitude(ranjan.getLongitude())
                .phone(ranjan.getPhone())
                .adminUserId(admin.getUserid())
                .build();

        assertThrows(IllegalArgumentException.class,
                () -> hospitalService.updateHospital(RANJAN_HOSPITAL_ID, updateDto));
        assertEquals(SWATHI_HOSPITAL_ID, userRepo.findById(admin.getUserid()).orElseThrow().getHospitalId());
    }

    @Test
    void registrationOptionsReturnsRealHospitals() {
        List<HospitalOptionDTO> options = hospitalService.getHospitalOptions();
        assertTrue(options.stream().anyMatch(h -> Integer.valueOf(SWATHI_HOSPITAL_ID).equals(h.getHospitalId())));
        assertTrue(options.stream().anyMatch(h -> Integer.valueOf(RANJAN_HOSPITAL_ID).equals(h.getHospitalId())));
    }

    @Test
    void genericRegistrationBlocksPrivilegedRolesAndDbConstraintBlocksPatientHospital() {
        RegisterRequest adminAttempt = new RegisterRequest();
        adminAttempt.setUsername("sneakyadmin");
        adminAttempt.setEmail("sneakyadmin@aura.test");
        adminAttempt.setPassword("password123");
        adminAttempt.setRole(Users.Role.HOSPITAL_ADMIN);

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> registerService.newRegister(adminAttempt));
        assertEquals(HttpStatus.FORBIDDEN, ex.getStatusCode());

        assertThrows(DataIntegrityViolationException.class, () ->
                jdbcTemplate.update(
                        "INSERT INTO users (username, user_email, password, role, hospital_id, created_at) " +
                                "VALUES ('badpat', 'badpat@aura.test', 'hashedpw', 'PATIENT', ?, NOW())",
                        SWATHI_HOSPITAL_ID
                )
        );
    }
}
