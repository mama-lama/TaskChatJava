package org.example.security;

import org.example.service.ChatService;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.ChannelInterceptor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import java.security.Principal;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;


@Component
public class StompAuthInterceptor implements ChannelInterceptor {
    private static final Pattern CHAT_TOPIC = Pattern.compile("^/topic/chats/(\\d+)$");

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
            case SEND -> {
                String destination = accessor.getDestination();
                if (destination != null && destination.startsWith("/topic")) {
                    throw new AccessDeniedException("Отправка сообщений напрямую в /topic запрещена");
                }
            }
            default -> {
            }
        }

        return message;
    }

    private void authorizeSubscription(StompHeaderAccessor accessor) {
        ChatUserPrincipal principal = requirePrincipal(accessor);
        String destination = accessor.getDestination();
        if (destination == null) {
            throw new AccessDeniedException("Не указан топик для подписки");
        }

        Matcher matcher = CHAT_TOPIC.matcher(destination);
        if (!matcher.matches()) {
            throw new AccessDeniedException("Подписка на этот топик запрещена");
        }

        long chatId;
        try {
            chatId = Long.parseLong(matcher.group(1));
        } catch (NumberFormatException exception) {
            throw new AccessDeniedException("Некорректный идентификатор чата");
        }

        if (!chatService.isMember(chatId, principal.getId())) {
            throw new AccessDeniedException("Вы не участник этого чата");
        }
    }

    private ChatUserPrincipal requirePrincipal(StompHeaderAccessor accessor) {
        ChatUserPrincipal principal = extractPrincipal(accessor.getUser());
        if (principal == null) {
            throw new AccessDeniedException("Требуется авторизация");
        }
        return principal;
    }

    private ChatUserPrincipal extractPrincipal(Principal user) {
        if (user instanceof ChatUserPrincipal principal) {
            return principal;
        }
        if (user instanceof Authentication authentication
                && authentication.getPrincipal() instanceof ChatUserPrincipal principal) {
            return principal;
        }
        return null;
    }
}
