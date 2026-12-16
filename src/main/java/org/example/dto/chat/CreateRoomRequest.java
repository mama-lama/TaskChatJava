package org.example.dto.chat;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record CreateRoomRequest(
        @NotBlank(message = "Название комнаты обязательно")
        @Size(max = 100, message = "Название комнаты не может быть длиннее 100 символов")
        String title,

        @Size(max = 500, message = "Описание комнаты не может быть длиннее 500 символов")
        String description
) {
}
