package com.project.aura.Controller;

import com.project.aura.DTO.DiabetesPredictionRequestDTO;
import com.project.aura.DTO.HeartPredictionRequestDTO;
import com.project.aura.DTO.PredictionRequestDTO;
import com.project.aura.DTO.PredictionResponseDTO;
import com.project.aura.Service.PredictionService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/predict")
public class PredictionController {

    private final PredictionService predictionService;

    public PredictionController(PredictionService predictionService) {
        this.predictionService = predictionService;
    }

    /**
     * POST /api/predict
     * Unified Disease Risk Prediction Gateway (forwards to Python FastAPI /predict)
     */
    @PostMapping
    public ResponseEntity<PredictionResponseDTO> predict(@RequestBody PredictionRequestDTO request) {
        return ResponseEntity.ok(predictionService.predict(request));
    }

    /**
     * POST /api/predict/analyze-all
     * Unified Multi-Model Clinical Risk Analysis (forwards to Python FastAPI /predict/analyze-all)
     */
    @PostMapping("/analyze-all")
    public ResponseEntity<Map<String, Object>> analyzeAll(@RequestBody Map<String, Object> payload) {
        return ResponseEntity.ok(predictionService.analyzeAll(payload));
    }

    /**
     * POST /api/predict/diabetes
     * Real ML inference for Diabetes Risk (Pima Indian Cohort) via FastAPI
     */
    @PostMapping("/diabetes")
    public ResponseEntity<PredictionResponseDTO> predictDiabetes(@RequestBody DiabetesPredictionRequestDTO request) {
        return ResponseEntity.ok(predictionService.predictDiabetes(request));
    }

    /**
     * POST /api/predict/heart
     * Real ML inference for Cardiovascular Disease Risk (Cleveland Cohort) via FastAPI
     */
    @PostMapping("/heart")
    public ResponseEntity<PredictionResponseDTO> predictHeart(@RequestBody HeartPredictionRequestDTO request) {
        return ResponseEntity.ok(predictionService.predictHeart(request));
    }

    /**
     * GET /api/predict/symptoms/catalog
     * Fetch canonical symptom catalog from the FastAPI symptom-disease classifier
     */
    @GetMapping("/symptoms/catalog")
    public ResponseEntity<Map<String, Object>> getSymptomCatalog() {
        return ResponseEntity.ok(predictionService.getSymptomCatalog());
    }

    /**
     * POST /api/predict/symptoms
     * Symptom-to-Disease ML prediction (forwards to Python FastAPI /predict/symptoms)
     */
    @PostMapping("/symptoms")
    public ResponseEntity<Map<String, Object>> predictSymptoms(@RequestBody Map<String, Object> payload) {
        return ResponseEntity.ok(predictionService.predictSymptoms(payload));
    }

    /**
     * GET /api/predict/health
     * Health check endpoint querying the underlying FastAPI prediction microservice
     */
    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> checkHealth() {
        return ResponseEntity.ok(predictionService.checkHealth());
    }
}
