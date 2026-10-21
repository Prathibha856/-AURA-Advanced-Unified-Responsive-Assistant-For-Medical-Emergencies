package com.project.aura.DTO;

import com.fasterxml.jackson.annotation.JsonAlias;
import com.fasterxml.jackson.annotation.JsonProperty;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.util.List;
import java.util.Map;

@Getter
@Setter
@NoArgsConstructor
public class ChatResponseDTO {

    private String response;

    @JsonProperty("isEmergency")
    @JsonAlias({"is_emergency", "isEmergency", "emergency"})
    private boolean isEmergency;

    @JsonProperty("is_emergency")
    public boolean isEmergencySnake() {
        return this.isEmergency;
    }

    private List<Map<String, Object>> sources;
}