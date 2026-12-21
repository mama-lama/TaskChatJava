package org.example.dto.chat;

import jakarta.validation.constraints.Size;

public record UpdateChatRequest(
        @Size(max = 100, message = "Название не может быть длиннее 100 символов")
        String title,

        @Size(max = 500, message = "Описание не может быть длиннее 500 символов")
        String description
) {
}
