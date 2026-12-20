package org.example.dto.user;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record UpdateProfileRequest(
        @NotBlank(message = "Отображаемое имя не может быть пустым")
        @Size(max = 64, message = "Отображаемое имя не может быть длиннее 64 символов")
        String displayName
) {
}
