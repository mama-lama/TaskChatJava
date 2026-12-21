package org.example.dto.auth;

import org.example.model.User;
import org.example.security.ChatUserPrincipal;

import java.util.UUID;

public record MeResponse(
        UUID id,
        String username,
        String email,
        String displayName
) {

    public static MeResponse from(User user) {
        return new MeResponse(
                user.getId(),
                user.getUsername(),
                user.getEmail(),
                user.getDisplayName()
        );
    }

    public static MeResponse from(ChatUserPrincipal principal) {
        return new MeResponse(
                principal.getId(),
                principal.getUsername(),
                principal.getEmail(),
                principal.getDisplayName()
        );
    }
}
