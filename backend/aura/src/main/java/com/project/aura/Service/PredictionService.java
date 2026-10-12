package com.project.aura.Service;

import com.project.aura.DTO.DiabetesPredictionRequestDTO;
import com.project.aura.DTO.HeartPredictionRequestDTO;
import com.project.aura.DTO.PredictionResponseDTO;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.*;
import org.springframework.stereotype.Service;
import org.springframework.web.client.HttpStatusCodeException;
import org.springframework.web.client.ResourceAccessException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@Service
public class PredictionService {

    private static final Logger log = LoggerFactory.getLogger(PredictionService.class);

    private final RestTemplate restTemplate;

    @Value("${python.predict.url:http://127.0.0.1:8001}")
    private String pythonPredictUrl;

    public PredictionService(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    public PredictionResponseDTO predictDiabetes(DiabetesPredictionRequestDTO request) {
        if (request == null) {
            throw new IllegalArgumentException("Prediction request cannot be empty");
        }
        if (request.getGlucose() == null || request.getBmi() == null || request.getAge() == null) {
            throw new IllegalArgumentException("Missing required clinical parameters (Glucose, BMI, Age)");
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        HttpEntity<DiabetesPredictionRequestDTO> entity = new HttpEntity<>(request, headers);

        try {
            ResponseEntity<PredictionResponseDTO> response = restTemplate.exchange(
                    pythonPredictUrl + "/thyroid/predict/diabetes_pima",
                    HttpMethod.POST,
                    entity,
                    PredictionResponseDTO.class
            );
            return response.getBody();
        } catch (HttpStatusCodeException ex) {
            log.error("FastAPI diabetes prediction error {}: {}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new ResponseStatusException(ex.getStatusCode(), "Prediction model error: " + ex.getResponseBodyAsString());
        } catch (ResourceAccessException ex) {
            log.error("Unable to connect to AI prediction service at {}: {}", pythonPredictUrl, ex.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI prediction service is currently unavailable");
        } catch (Exception ex) {
            log.error("Unexpected error during diabetes prediction: {}", ex.getMessage(), ex);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected error: " + ex.getMessage());
        }
    }

    public PredictionResponseDTO predictHeart(HeartPredictionRequestDTO request) {
        if (request == null) {
            throw new IllegalArgumentException("Prediction request cannot be empty");
        }
        if (request.getAge() == null || request.getTrestbps() == null || request.getChol() == null) {
            throw new IllegalArgumentException("Missing required clinical parameters (age, trestbps, chol)");
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        HttpEntity<HeartPredictionRequestDTO> entity = new HttpEntity<>(request, headers);

        try {
            ResponseEntity<PredictionResponseDTO> response = restTemplate.exchange(
                    pythonPredictUrl + "/cardio/heart",
                    HttpMethod.POST,
                    entity,
                    PredictionResponseDTO.class
            );
            return response.getBody();
        } catch (HttpStatusCodeException ex) {
            log.error("FastAPI heart prediction error {}: {}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new ResponseStatusException(ex.getStatusCode(), "Prediction model error: " + ex.getResponseBodyAsString());
        } catch (ResourceAccessException ex) {
            log.error("Unable to connect to AI prediction service at {}: {}", pythonPredictUrl, ex.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI prediction service is currently unavailable");
        } catch (Exception ex) {
            log.error("Unexpected error during heart prediction: {}", ex.getMessage(), ex);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected error: " + ex.getMessage());
        }
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> checkHealth() {
        try {
            ResponseEntity<Map> response = restTemplate.getForEntity(
                    pythonPredictUrl + "/health",
                    Map.class
            );
            return (Map<String, Object>) response.getBody();
        } catch (Exception ex) {
            log.warn("Prediction service health probe failed: {}", ex.getMessage());
            return Map.of("status", "DOWN", "error", ex.getMessage() != null ? ex.getMessage() : "Connection failed");
        }
    }
}
