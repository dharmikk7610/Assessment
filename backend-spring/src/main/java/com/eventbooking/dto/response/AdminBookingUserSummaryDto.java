package com.eventbooking.dto.response;

import java.util.UUID;

public record AdminBookingUserSummaryDto(UUID id, String name, String email) {}
