package com.eventbooking.dto.request;

import com.fasterxml.jackson.annotation.JsonAnySetter;
import com.fasterxml.jackson.annotation.JsonIgnore;
import jakarta.validation.constraints.AssertTrue;
import java.util.LinkedHashSet;
import java.util.Set;

public abstract class StrictRequest {

    @JsonIgnore
    private final Set<String> unknownFields = new LinkedHashSet<>();

    @JsonAnySetter
    void captureUnknownField(String name, Object value) {
        if (name != null) {
            unknownFields.add(name);
        }
    }

    @JsonIgnore
    @AssertTrue(message = "Request contains unsupported fields")
    public boolean isStrictPayload() {
        return unknownFields.isEmpty();
    }
}
