package org.example.repository.view;

import java.time.Instant;
import java.util.UUID;

import org.example.model.ChatType;


public record ChatSummary(
        long id,
        ChatType type,
        String title,
        String description,
        UUID ownerId,
        Instant createdAt,
        int memberCount,
        int unreadCount,
        MessagePreview lastMessage,
        UserPreview peer
) {
}
