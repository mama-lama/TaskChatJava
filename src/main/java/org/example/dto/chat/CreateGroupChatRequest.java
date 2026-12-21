package org.example.dto.chat;

import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record CreateGroupChatRequest(
        @NotBlank(message = "Название группы обязательно")
        @Size(max = 100, message = "Название группы не может быть длиннее 100 символов")
        String title,

        @NotNull(message = "Максимальное число участников обязательно")
        @Min(value = 1, message = "В группе должен быть хотя бы один участник")
        @Max(value = 500, message = "В группе не может быть больше 500 участников")
        Integer maxUsers
) {
}
