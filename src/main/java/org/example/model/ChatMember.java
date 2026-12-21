package org.example.model;

import java.time.Instant;
import java.util.Objects;

public record ChatMember(User user, ChatRole role, Instant joinedAt) {

    public ChatMember {
        Objects.requireNonNull(user, "user");
        Objects.requireNonNull(role, "role");
        Objects.requireNonNull(joinedAt, "joinedAt");
    }
}
