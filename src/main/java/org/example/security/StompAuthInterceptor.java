package org.example.security;

import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.example.service.ChatService;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;


@Component
public class StompAuthInterceptor implements ChannelInterceptor {
    private static final Pattern CHAT_TOPIC =
            Pattern.compile("^/topic/chats/(\\d+)(?:/(?:presence|typing))?$");
    private static final Pattern USER_TOPIC =
            Pattern.compile("^/topic/users/([0-9a-fA-F-]{36})$");
    private static final Pattern TYPING_DESTINATION =
            Pattern.compile("^/app/chats/(\\d+)/typing$");

    private final ChatService chatService;

    public StompAuthInterceptor(ChatService chatService) {
        this.chatService = chatService;
    }

    @Override
    public Message<?> preSend(Message<?> message, MessageChannel channel) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(message);
        StompCommand command = accessor.getCommand();
        if (command == null) {
            return message;
        }

        switch (command) {
            case CONNECT -> requirePrincipal(accessor);
            case SUBSCRIBE -> authorizeSubscription(accessor);
            case SEND -> authorizeSend(accessor);
            default -> {
            }
        }

        return message;
    }

    private void authorizeSend(StompHeaderAccessor accessor) {
        ChatUserPrincipal principal = requirePrincipal(accessor);
        String destination = accessor.getDestination();
        if (destination == null) {
            throw new AccessDeniedException("Не указан адрес отправки");
        }
        if (destination.startsWith("/topic")) {
            throw new AccessDeniedException("Отправка сообщений напрямую в /topic запрещена");
        }
        if (!destination.startsWith("/app/")) {
            throw new AccessDeniedException("Отправка разрешена только в /app");
        }
        Matcher typingMatcher = TYPING_DESTINATION.matcher(destination);
        if (typingMatcher.matches()) {
            long chatId;
            try {
                chatId = Long.parseLong(typingMatcher.group(1));
            } catch (NumberFormatException exception) {
                throw new AccessDeniedException("Некорректный идентификатор чата");
            }
            if (!chatService.canType(chatId, principal.getId())) {
                throw new AccessDeniedException("Нет доступа к отправке typing в этот чат");
            }
        }
    }

    private void authorizeSubscription(StompHeaderAccessor accessor) {
        ChatUserPrincipal principal = requirePrincipal(accessor);
        String destination = accessor.getDestination();
        if (destination == null) {
            throw new AccessDeniedException("Не указан топик для подписки");
        }

        Matcher userMatcher = USER_TOPIC.matcher(destination);
        if (userMatcher.matches()) {
            UUID targetUserId;
            try {
                targetUserId = UUID.fromString(userMatcher.group(1));
            } catch (IllegalArgumentException exception) {
                throw new AccessDeniedException("Некорректный идентификатор пользователя");
            }
            if (!targetUserId.equals(principal.getId())) {
                throw new AccessDeniedException("Нельзя подписаться на чужой пользовательский топик");
            }
            return;
        }

        Matcher chatMatcher = CHAT_TOPIC.matcher(destination);
        if (!chatMatcher.matches()) {
            throw new AccessDeniedException("Подписка на этот топик запрещена");
        }

        long chatId;
        try {
            chatId = Long.parseLong(chatMatcher.group(1));
        } catch (NumberFormatException exception) {
            throw new AccessDeniedException("Некорректный идентификатор чата");
        }

        if (!chatService.isMember(chatId, principal.getId())) {
            throw new AccessDeniedException("Вы не участник этого чата");
        }
    }

    private ChatUserPrincipal requirePrincipal(StompHeaderAccessor accessor) {
        ChatUserPrincipal principal = ChatUserPrincipal.from(accessor.getUser());
        if (principal == null) {
            throw new AccessDeniedException("Требуется авторизация");
        }
        return principal;
    }
}
