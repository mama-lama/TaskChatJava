package org.example.messaging;

import org.example.security.ChatUserPrincipal;
import org.springframework.context.event.EventListener;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.messaging.SessionConnectedEvent;
import org.springframework.web.socket.messaging.SessionDisconnectEvent;

@Component
public class PresenceEventListener {

    private final PresenceService presenceService;

    public PresenceEventListener(PresenceService presenceService) {
        this.presenceService = presenceService;
    }

    @EventListener
    public void onConnected(SessionConnectedEvent event) {
        StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
        ChatUserPrincipal principal = ChatUserPrincipal.from(
                event.getUser() != null ? event.getUser() : accessor.getUser());
        String sessionId = accessor.getSessionId();
        if (principal != null && sessionId != null) {
            presenceService.userConnected(principal.getId(), sessionId);
        }
    }

    @EventListener
    public void onDisconnected(SessionDisconnectEvent event) {
        ChatUserPrincipal principal = ChatUserPrincipal.from(event.getUser());
        if (principal == null) {
            StompHeaderAccessor accessor = StompHeaderAccessor.wrap(event.getMessage());
            principal = ChatUserPrincipal.from(accessor.getUser());
        }
        if (principal != null && event.getSessionId() != null) {
            presenceService.userDisconnected(principal.getId(), event.getSessionId());
        }
    }
}
