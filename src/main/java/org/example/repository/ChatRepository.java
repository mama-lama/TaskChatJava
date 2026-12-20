package org.example.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.example.model.Chat;
import org.example.model.ChatMember;
import org.example.model.ChatRole;
import org.example.model.User;
import org.example.repository.view.ChatSummary;
import org.example.repository.view.RoomSummary;

public interface ChatRepository {

    Chat create(Chat chat);

    Optional<Chat> findById(long chatId);

    Optional<Long> findPrivateChatId(UUID firstUserId, UUID secondUserId);

    List<ChatSummary> listForUser(UUID userId);

    Optional<ChatSummary> findSummaryForUser(long chatId, UUID userId);

    List<Long> findChatIdsForUser(UUID userId);

    List<RoomSummary> listRooms(UUID userId, String search, int offset, int limit);

    long countRooms(String search);

    void updateTitle(long chatId, String title);

    void updateDescription(long chatId, String description);

    void delete(long chatId);

    List<ChatMember> findMembers(long chatId);

    boolean isMember(long chatId, UUID userId);

    void addMember(long chatId, UUID userId, ChatRole role);

    void removeMember(long chatId, UUID userId);

    void setLastRead(long chatId, UUID userId, long messageId);

    void ban(long chatId, UUID userId);

    void unban(long chatId, UUID userId);

    List<User> findBannedUsers(long chatId);
}
