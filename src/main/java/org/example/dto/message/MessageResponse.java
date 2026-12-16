package org.example.dto.message;

import org.example.dto.user.UserResponse;
import org.example.model.Message;

import java.time.Instant;

public record MessageResponse(
        long id,
        long chatId,
        UserResponse sender,
        String text,
        Instant createdAt,
        Instant editedAt,
        Instant deletedAt
) {

    public static MessageResponse from(Message message) {
        return new MessageResponse(
                message.getId(),
                message.getChatId(),
                UserResponse.from(message.getSender()),
                message.getText(),
                message.getCreatedAt(),
                message.getEditedAt(),
                message.getDeletedAt()
        );
    }
}
