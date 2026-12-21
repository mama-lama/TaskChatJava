package org.example.repository.view;

import org.example.model.User;

import java.util.UUID;

public record UserPreview(UUID id, String username, String displayName) {

    public static UserPreview from(User user) {
        return new UserPreview(user.getId(), user.getUsername(), user.getDisplayName());
    }
}
