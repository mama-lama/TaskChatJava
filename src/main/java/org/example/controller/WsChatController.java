package org.example.controller;

import org.example.dto.chat.TypingRequest;
import org.example.model.User;
import org.example.security.ChatUserPrincipal;
import org.example.service.ChatService;
import org.springframework.messaging.handler.annotation.DestinationVariable;
import org.springframework.messaging.handler.annotation.MessageMapping;
import org.springframework.messaging.handler.annotation.Payload;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Controller;

import java.security.Principal;
import java.util.UUID;

@Controller
public class WsChatController {

    private final ChatService chatService;
    private final SimpMessagingTemplate messagingTemplate;

    public WsChatController(ChatService chatService,
                            SimpMessagingTemplate messagingTemplate) {
        this.chatService = chatService;
        this.messagingTemplate = messagingTemplate;
    }

    @MessageMapping("/chats/{chatId}/typing")
    public void typing(@DestinationVariable long chatId,
                       Principal principal,
                       @Payload(required = false) TypingRequest request) {
        ChatUserPrincipal userPrincipal = ChatUserPrincipal.from(principal);
        if (userPrincipal == null) {
            throw new AccessDeniedException("Требуется авторизация");
        }
        User user = chatService.requireTypingAllowed(chatId, userPrincipal.getId());
        boolean typing = request == null || request.typing() == null || request.typing();
        messagingTemplate.convertAndSend(
                "/topic/chats/" + chatId + "/typing",
                new TypingEvent(user.getId(), user.getDisplayName(), typing)
        );
    }

    public record TypingEvent(UUID userId, String displayName, boolean typing) {
    }
}
