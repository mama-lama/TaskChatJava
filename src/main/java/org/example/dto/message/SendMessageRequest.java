package org.example.dto.message;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record SendMessageRequest(
        @NotBlank(message = "Текст сообщения не может быть пустым")
        @Size(max = 4000, message = "Текст сообщения не может быть длиннее 4000 символов")
        String text
) {
}
