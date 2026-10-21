package com.project.aura.DTO;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class DiabetesPredictionRequestDTO {

    @JsonProperty("Pregnancies")
    @JsonAlias({"pregnancies", "Pregnancies"})
    private Double pregnancies;

    @JsonProperty("Glucose")
    @JsonAlias({"glucose", "Glucose"})
    private Double glucose;

    @JsonProperty("BloodPressure")
    @JsonAlias({"bloodPressure", "BloodPressure", "blood_pressure"})
    private Double bloodPressure;

    @JsonProperty("SkinThickness")
    @JsonAlias({"skinThickness", "SkinThickness", "skin_thickness"})
    private Double skinThickness;

    @JsonProperty("Insulin")
    @JsonAlias({"insulin", "Insulin"})
    private Double insulin;

    @JsonProperty("BMI")
    @JsonAlias({"bmi", "BMI"})
    private Double bmi;

    @JsonProperty("DiabetesPedigreeFunction")
    @JsonAlias({"diabetesPedigreeFunction", "DiabetesPedigreeFunction", "diabetes_pedigree_function"})
    private Double diabetesPedigreeFunction;

    @JsonProperty("Age")
    @JsonAlias({"age", "Age"})
    private Double age;
}
