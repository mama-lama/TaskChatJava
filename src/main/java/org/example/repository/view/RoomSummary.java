package org.example.repository.view;

import java.time.Instant;
import java.util.UUID;

public record RoomSummary(
        long id,
        String title,
        String description,
        UUID ownerId,
        Instant createdAt,
        int memberCount,
        boolean member
) {
}
