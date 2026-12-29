package com.project.aura.Service;

import com.project.aura.DTO.DiabetesPredictionRequestDTO;
import com.project.aura.DTO.HeartPredictionRequestDTO;
import com.project.aura.DTO.PredictionRequestDTO;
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

    @Value("${python.prediction.url:${python.predict.url:http://127.0.0.1:8001}}")
    private String pythonPredictUrl;

    public PredictionService(RestTemplate restTemplate) {
        this.restTemplate = restTemplate;
    }

    /**
     * Unified Disease Risk Prediction Gateway
     * Forwards { disease, inputs } to Python FastAPI POST /predict on port 8001
     */
    public PredictionResponseDTO predict(PredictionRequestDTO request) {
        if (request == null || request.getDisease() == null || request.getDisease().trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Disease identifier is required");
        }
        if (request.getInputs() == null || request.getInputs().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Clinical inputs map cannot be empty");
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        HttpEntity<PredictionRequestDTO> entity = new HttpEntity<>(request, headers);

        try {
            ResponseEntity<PredictionResponseDTO> response = restTemplate.exchange(
                    pythonPredictUrl + "/predict",
                    HttpMethod.POST,
                    entity,
                    PredictionResponseDTO.class
            );
            return response.getBody();
        } catch (HttpStatusCodeException ex) {
            log.error("FastAPI unified prediction error {}: {}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new ResponseStatusException(ex.getStatusCode(), "Prediction model error: " + ex.getResponseBodyAsString());
        } catch (ResourceAccessException ex) {
            log.error("Unable to connect to AI prediction service at {}: {}", pythonPredictUrl, ex.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI prediction service is currently unavailable");
        } catch (Exception ex) {
            log.error("Unexpected error during unified prediction: {}", ex.getMessage(), ex);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected error: " + ex.getMessage());
        }
    }

    /**
     * Unified Multi-Model Clinical Risk Analysis
     * Forwards arbitrary clinical parameters to Python FastAPI POST /predict/analyze-all on port 8001
     */
    @SuppressWarnings("unchecked")
    public Map<String, Object> analyzeAll(Map<String, Object> payload) {
        if (payload == null || payload.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Clinical parameters payload cannot be empty");
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(payload, headers);

        try {
            ResponseEntity<Map> response = restTemplate.exchange(
                    pythonPredictUrl + "/predict/analyze-all",
                    HttpMethod.POST,
                    entity,
                    Map.class
            );
            return (Map<String, Object>) response.getBody();
        } catch (HttpStatusCodeException ex) {
            log.error("FastAPI analyze-all prediction error {}: {}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new ResponseStatusException(ex.getStatusCode(), "Prediction model error: " + ex.getResponseBodyAsString());
        } catch (ResourceAccessException ex) {
            log.error("Unable to connect to AI prediction service at {}: {}", pythonPredictUrl, ex.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI prediction service is currently unavailable");
        } catch (Exception ex) {
            log.error("Unexpected error during multi-model analysis: {}", ex.getMessage(), ex);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected error: " + ex.getMessage());
        }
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
    public Map<String, Object> getSymptomCatalog() {
        try {
            ResponseEntity<Map> response = restTemplate.getForEntity(
                    pythonPredictUrl + "/symptoms/catalog",
                    Map.class
            );
            return (Map<String, Object>) response.getBody();
        } catch (HttpStatusCodeException ex) {
            log.error("FastAPI symptom catalog error {}: {}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new ResponseStatusException(ex.getStatusCode(), "Symptom catalog error: " + ex.getResponseBodyAsString());
        } catch (ResourceAccessException ex) {
            log.error("Unable to connect to AI prediction service at {}: {}", pythonPredictUrl, ex.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI prediction service is currently unavailable");
        } catch (Exception ex) {
            log.error("Unexpected error fetching symptom catalog: {}", ex.getMessage(), ex);
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Unexpected error: " + ex.getMessage());
        }
    }

    @SuppressWarnings("unchecked")
    public Map<String, Object> predictSymptoms(Map<String, Object> payload) {
        if (payload == null || payload.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Symptom selection payload cannot be empty");
        }

        HttpHeaders headers = new HttpHeaders();
        headers.setContentType(MediaType.APPLICATION_JSON);
        HttpEntity<Map<String, Object>> entity = new HttpEntity<>(payload, headers);

        try {
            ResponseEntity<Map> response = restTemplate.exchange(
                    pythonPredictUrl + "/predict/symptoms",
                    HttpMethod.POST,
                    entity,
                    Map.class
            );
            return (Map<String, Object>) response.getBody();
        } catch (HttpStatusCodeException ex) {
            log.error("FastAPI symptom prediction error {}: {}", ex.getStatusCode(), ex.getResponseBodyAsString());
            throw new ResponseStatusException(ex.getStatusCode(), "Symptom prediction error: " + ex.getResponseBodyAsString());
        } catch (ResourceAccessException ex) {
            log.error("Unable to connect to AI prediction service at {}: {}", pythonPredictUrl, ex.getMessage());
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "AI prediction service is currently unavailable");
        } catch (Exception ex) {
            log.error("Unexpected error during symptom prediction: {}", ex.getMessage(), ex);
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
