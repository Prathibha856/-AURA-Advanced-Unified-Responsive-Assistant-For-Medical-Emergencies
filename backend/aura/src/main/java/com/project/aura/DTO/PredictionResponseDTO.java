package com.project.aura.DTO;

import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;
import java.util.Map;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class PredictionResponseDTO {

    private String disease;
    private String model;
    private String prediction;

    @JsonProperty("class_index")
    private Integer classIndex;

    @JsonProperty("risk_percentage")
    private Double riskPercentage;

    @JsonProperty("confidence_percentage")
    private Double confidencePercentage;

    @JsonProperty("class_probabilities")
    private Map<String, Double> classProbabilities;

    private String description;
    private List<String> precautions;
    private String disclaimer;
}
