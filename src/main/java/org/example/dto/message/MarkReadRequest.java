package org.example.dto.message;

import jakarta.validation.constraints.NotNull;

public record MarkReadRequest(
        @NotNull(message = "Нужно указать id сообщения")
        Long messageId
) {
}
