package org.example.messaging;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.example.dto.message.MessageResponse;
import org.example.dto.user.UserResponse;
import org.example.model.Message;
import org.example.model.User;
import org.example.repository.ChatRepository;
import org.example.repository.view.ChatSummary;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Component
public class ChatEventPublisher {

    public static final String MESSAGE_CREATED = "MESSAGE_CREATED";
    public static final String CHAT_UPDATED = "CHAT_UPDATED";
    public static final String CHAT_DELETED = "CHAT_DELETED";
    public static final String USER_UPDATED = "USER_UPDATED";

    private final ObjectProvider<SimpMessagingTemplate> messagingTemplateProvider;
    private final ChatRepository chatRepository;

    public ChatEventPublisher(ObjectProvider<SimpMessagingTemplate> messagingTemplateProvider,
                              ChatRepository chatRepository) {
        this.messagingTemplateProvider = messagingTemplateProvider;
        this.chatRepository = chatRepository;
    }

    public void messageCreated(Message message, Collection<UUID> recipientIds) {
        MessageResponse payload = MessageResponse.from(message);
        Set<UUID> recipients = new LinkedHashSet<>(recipientIds);
        afterCommit(() -> recipients.forEach(userId ->
                sendNow(userId, MESSAGE_CREATED, payload)));
    }

    public void chatUpdated(long chatId, UUID recipientId) {
        chatUpdated(chatId, List.of(recipientId));
    }

    public void chatUpdated(long chatId, Collection<UUID> recipientIds) {
        List<PersonalSummary> updates = new ArrayList<>();
        for (UUID userId : new LinkedHashSet<>(recipientIds)) {
            chatRepository.findSummaryForUser(chatId, userId)
                    .ifPresent(summary -> updates.add(new PersonalSummary(userId, summary)));
        }
        afterCommit(() -> updates.forEach(update ->
                sendNow(update.userId(), CHAT_UPDATED, update.summary())));
    }

    public void chatUpdatedToMembers(long chatId) {
        List<UUID> recipientIds = chatRepository.findMembers(chatId).stream()
                .map(member -> member.user().getId())
                .toList();
        chatUpdated(chatId, recipientIds);
    }

    public void chatDeleted(Collection<UUID> recipientIds, long chatId, String reason) {
        ChatDeletedPayload payload = new ChatDeletedPayload(chatId, reason);
        Set<UUID> recipients = new LinkedHashSet<>(recipientIds);
        afterCommit(() -> recipients.forEach(userId ->
                sendNow(userId, CHAT_DELETED, payload)));
    }

    public void userUpdated(User user) {
        UserResponse payload = UserResponse.from(user);
        Set<UUID> recipients = new LinkedHashSet<>();
        recipients.add(user.getId());
        for (Long chatId : chatRepository.findChatIdsForUser(user.getId())) {
            for (var member : chatRepository.findMembers(chatId)) {
                recipients.add(member.user().getId());
            }
        }
        afterCommit(() -> recipients.forEach(userId ->
                sendNow(userId, USER_UPDATED, payload)));
    }

    private void sendNow(UUID userId, String type, Object payload) {
        messagingTemplateProvider.getObject().convertAndSend(
                "/topic/users/" + userId,
                new WsEvent(type, payload)
        );
    }

    private void afterCommit(Runnable action) {
        if (TransactionSynchronizationManager.isSynchronizationActive()
                && TransactionSynchronizationManager.isActualTransactionActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    action.run();
                }
            });
        } else {
            action.run();
        }
    }

    public record WsEvent(String type, Object payload) {
    }

    public record ChatDeletedPayload(long chatId, String reason) {
    }

    private record PersonalSummary(UUID userId, ChatSummary summary) {
    }
}
