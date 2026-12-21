package org.example.messaging;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

import org.example.repository.ChatRepository;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Service;


@Service
public class PresenceService {

    private final ChatRepository chatRepository;
    private final ObjectProvider<SimpMessagingTemplate> messagingTemplateProvider;
    private final Map<UUID, Set<String>> sessionsByUser = new java.util.HashMap<>();

    public PresenceService(ChatRepository chatRepository,
                           ObjectProvider<SimpMessagingTemplate> messagingTemplateProvider) {
        this.chatRepository = chatRepository;
        this.messagingTemplateProvider = messagingTemplateProvider;
    }

    public void userConnected(UUID userId, String sessionId) {
        boolean becameOnline = false;
        synchronized (this) {
            Set<String> sessions = sessionsByUser.computeIfAbsent(userId, id -> new HashSet<>());
            boolean wasOnline = !sessions.isEmpty();
            if (sessions.add(sessionId) && !wasOnline) {
                becameOnline = true;
            }
        }
        if (becameOnline) {
            broadcast(userId, true);
        }
    }

    public void userDisconnected(UUID userId, String sessionId) {
        boolean becameOffline = false;
        synchronized (this) {
            Set<String> sessions = sessionsByUser.get(userId);
            if (sessions == null) {
                return;
            }
            boolean removed = sessions.remove(sessionId);
            if (sessions.isEmpty()) {
                sessionsByUser.remove(userId);
                becameOffline = removed;
            }
        }
        if (becameOffline) {
            broadcast(userId, false);
        }
    }

    public synchronized boolean isOnline(UUID userId) {
        Set<String> sessions = sessionsByUser.get(userId);
        return sessions != null && !sessions.isEmpty();
    }

    private void broadcast(UUID userId, boolean online) {
        List<Long> chatIds = chatRepository.findChatIdsForUser(userId);
        Map<String, Object> payload = Map.of(
                "userId", userId.toString(),
                "online", online
        );
        for (Long chatId : chatIds) {
            messagingTemplateProvider.getObject().convertAndSend(
                    "/topic/chats/" + chatId + "/presence",
                    (Object) payload
            );
        }
    }
}
