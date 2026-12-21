package org.example.dto.chat;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

public record AddMemberRequest(
        @NotNull(message = "Нужно указать пользователя")
        UUID userId
) {
}
