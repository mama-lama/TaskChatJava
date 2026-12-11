package org.example.repository.view;

import org.example.model.ChatType;

import java.time.Instant;
import java.util.UUID;

/**
 * One row of the "my chats" list. {@code peer} is filled only for private chats,
 * where there is no stored title.
 */
public record ChatSummary(
        long id,
        ChatType type,
        String title,
        UUID ownerId,
        Instant createdAt,
        int memberCount,
        int unreadCount,
        MessagePreview lastMessage,
        UserPreview peer
) {
}
