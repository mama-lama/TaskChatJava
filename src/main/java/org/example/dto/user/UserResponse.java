package org.example.dto.user;

import org.example.model.User;
import org.example.repository.view.UserPreview;

import java.util.UUID;

public record UserResponse(
        UUID id,
        String username,
        String displayName
) {

    public static UserResponse from(User user) {
        return new UserResponse(user.getId(), user.getUsername(), user.getDisplayName());
    }

    public static UserResponse from(UserPreview preview) {
        return new UserResponse(preview.id(), preview.username(), preview.displayName());
    }
}
