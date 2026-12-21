package org.example.dto.message;

import org.example.service.MessagePage;

import java.util.List;

public record MessagePageResponse(
        List<MessageResponse> messages,
        boolean hasMore
) {

    public static MessagePageResponse from(MessagePage page) {
        return new MessagePageResponse(
                page.messages().stream().map(MessageResponse::from).toList(),
                page.hasMore()
        );
    }
}
