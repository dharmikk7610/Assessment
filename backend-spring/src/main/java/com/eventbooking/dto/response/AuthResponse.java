package com.eventbooking.dto.response;

public record AuthResponse(String token, PublicUserDto user) {}
