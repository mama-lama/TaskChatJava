package org.example.dto.chat;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record CreatePrivateChatRequest(
        @NotNull(message = "Нужно указать пользователя")
        UUID otherUserId
) {
}
