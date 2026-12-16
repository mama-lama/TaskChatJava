package org.example.dto.auth;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public record RegisterRequest(
        @NotBlank(message = "Имя пользователя обязательно")
        @Pattern(
                regexp = "^[A-Za-z0-9_]{3,32}$",
                message = "Имя пользователя должно содержать от 3 до 32 символов: a-z, 0-9, _"
        )
        String username,

        @NotBlank(message = "Email обязателен")
        @Email(message = "Некорректный email")
        @Size(max = 255, message = "Email не может быть длиннее 255 символов")
        String email,

        @Size(max = 64, message = "Отображаемое имя не может быть длиннее 64 символов")
        String displayName,

        @NotBlank(message = "Пароль обязателен")
        @Size(min = 8, max = 72, message = "Пароль должен содержать от 8 до 72 символов")
        String password
) {
}
