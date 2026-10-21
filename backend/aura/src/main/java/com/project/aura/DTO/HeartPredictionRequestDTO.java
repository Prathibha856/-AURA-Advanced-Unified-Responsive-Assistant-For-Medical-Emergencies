package com.project.aura.DTO;

import lombok.AllArgsConstructor;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
public class HeartPredictionRequestDTO {

    private Double age;
    private Double sex;
    private Double trestbps;
    private Double chol;
    private Double fbs;
    private Double restecg;
    private Double thalach;
}
