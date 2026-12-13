package com.eventbooking.mapper;

import com.eventbooking.dto.response.PublicUserDto;
import com.eventbooking.entity.User;

public final class UserMapper {

    private UserMapper() {}

    public static PublicUserDto toPublicUser(User user) {
        return new PublicUserDto(
                user.getId(), user.getName(), user.getEmail(), user.getRole(), user.getCreatedAt());
    }
}
