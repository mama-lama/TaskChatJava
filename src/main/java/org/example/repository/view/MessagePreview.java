package org.example.repository.view;

import java.time.Instant;

public record MessagePreview(
        long id,
        UserPreview sender,
        String text,
        Instant createdAt
) {
}
