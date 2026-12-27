package com.project.aura.Service;

import com.project.aura.DTO.HospitalDTO;
import com.project.aura.DTO.HospitalOptionDTO;
import com.project.aura.Entity.Hospital;
import com.project.aura.Entity.Users;
import com.project.aura.Exception.ResourceNotFoundException;
import com.project.aura.Repository.HospitalRepo;
import com.project.aura.Repository.UserRepo;
import jakarta.transaction.Transactional;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.Comparator;
import java.util.List;
import java.util.stream.Collectors;

@Service
public class HospitalService {

    @Autowired
    private HospitalRepo hospitalRepo;

    @Autowired
    private UserRepo userRepo;

    @Transactional
    public List<HospitalDTO> getAllHospitals() {
        return hospitalRepo.findAll().stream()
                .map(this::toDTO)
                .collect(Collectors.toList());
    }

    @Transactional
    public HospitalDTO getHospitalById(Integer id) {
        return toDTO(hospitalRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital not found: " + id)));
    }

    /**
     * Minimal list of hospitals (id + name) for public Hospital Admin registration dropdown.
     */
    @Transactional
    public List<HospitalOptionDTO> getHospitalOptions() {
        return hospitalRepo.findAll().stream()
                .sorted(Comparator.comparing(Hospital::getName, String.CASE_INSENSITIVE_ORDER))
                .map(h -> HospitalOptionDTO.builder()
                        .hospitalId(h.getHospitalId())
                        .name(h.getName())
                        .build())
                .collect(Collectors.toList());
    }

    /**
     * Returns the hospital managed by the given admin user.
     * Enables HOSPITAL_ADMIN users to look up their hospital using their JWT
     * userId while preserving compatibility with existing dashboards.
     */
    @Transactional
    public HospitalDTO getHospitalByAdminUserId(Integer userId) {
        Users user = userRepo.findById(userId)
                .orElseThrow(() -> new ResourceNotFoundException(
                        "No hospital found for admin user ID: " + userId));
        Hospital hospital = user.getHospital();
        if (hospital == null) {
            throw new ResourceNotFoundException(
                    "No hospital found for admin user ID: " + userId);
        }
        return toDTO(hospital);
    }

    @Transactional
    public HospitalDTO createHospital(HospitalDTO dto) {
        Hospital hospital = Hospital.builder()
                .name(dto.getName())
                .address(dto.getAddress())
                .latitude(dto.getLatitude())
                .longitude(dto.getLongitude())
                .phone(dto.getPhone())
                .build();

        Hospital saved = hospitalRepo.save(hospital);

        if (dto.getAdminUserId() != null) {
            assignHospitalAdmin(saved, dto.getAdminUserId());
        }

        return toDTO(saved);
    }

    @Transactional
    public HospitalDTO updateHospital(Integer id, HospitalDTO dto) {
        Hospital hospital = hospitalRepo.findById(id)
                .orElseThrow(() -> new ResourceNotFoundException("Hospital not found: " + id));

        hospital.setName(dto.getName());
        hospital.setAddress(dto.getAddress());
        hospital.setLatitude(dto.getLatitude());
        hospital.setLongitude(dto.getLongitude());
        hospital.setPhone(dto.getPhone());

        Hospital saved = hospitalRepo.save(hospital);

        if (dto.getAdminUserId() != null) {
            assignHospitalAdmin(saved, dto.getAdminUserId());
        }

        return toDTO(saved);
    }

    private void assignHospitalAdmin(Hospital hospital, Integer adminUserId) {
        Users admin = userRepo.findById(adminUserId)
                .orElseThrow(() -> new ResourceNotFoundException("Admin user not found: " + adminUserId));
        if (admin.getRole() != Users.Role.HOSPITAL_ADMIN) {
            throw new IllegalArgumentException("User " + adminUserId + " does not have HOSPITAL_ADMIN role.");
        }
        if (admin.getHospital() != null
                && !admin.getHospital().getHospitalId().equals(hospital.getHospitalId())) {
            throw new IllegalArgumentException(
                    "Admin user " + adminUserId + " is already assigned to another hospital.");
        }
        admin.setHospital(hospital);
        userRepo.save(admin);
    }

    public void deleteHospital(Integer id) {
        if (!hospitalRepo.existsById(id)) {
            throw new ResourceNotFoundException("Hospital not found: " + id);
        }
        hospitalRepo.deleteById(id);
    }

    @Transactional
    public void deleteHospitalByName(String name) {
        if (!hospitalRepo.existsByName(name)) {
            throw new ResourceNotFoundException("Hospital not found: " + name);
        }
        hospitalRepo.deleteByName(name);
    }

    // ── Mapper ──────────────────────────────────────────────────────────────────

    public HospitalDTO toDTO(Hospital h) {
        Integer primaryAdminUserId = userRepo
                .findFirstByHospital_HospitalIdAndRoleOrderByUseridAsc(
                        h.getHospitalId(),
                        Users.Role.HOSPITAL_ADMIN
                )
                .map(Users::getUserid)
                .orElse(null);

        return HospitalDTO.builder()
                .hospitalId(h.getHospitalId())
                .name(h.getName())
                .address(h.getAddress())
                .latitude(h.getLatitude())
                .longitude(h.getLongitude())
                .phone(h.getPhone())
                .adminUserId(primaryAdminUserId)
                .build();
    }
}