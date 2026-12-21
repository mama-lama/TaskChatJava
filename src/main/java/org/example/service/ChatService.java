package org.example.service;

import org.example.exception.ConflictException;
import org.example.exception.ForbiddenException;
import org.example.exception.NotFoundException;
import org.example.messaging.ChatEventPublisher;
import org.example.model.Chat;
import org.example.model.ChatMember;
import org.example.model.ChatRole;
import org.example.model.ChatType;
import org.example.model.GroupChat;
import org.example.model.Message;
import org.example.model.NamedChat;
import org.example.model.PrivateChat;
import org.example.model.RoomChat;
import org.example.model.User;
import org.example.repository.ChatRepository;
import org.example.repository.MessageRepository;
import org.example.repository.UserRepository;
import org.example.repository.view.ChatSummary;
import org.example.repository.view.RoomSummary;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class ChatService {
    private final ChatRepository chatRepository;
    private final UserRepository userRepository;
    private final MessageRepository messageRepository;
    private final ChatEventPublisher eventPublisher;

    public ChatService(ChatRepository chatRepository,
                       UserRepository userRepository,
                       MessageRepository messageRepository,
                       ChatEventPublisher eventPublisher) {
        this.chatRepository = chatRepository;
        this.userRepository = userRepository;
        this.messageRepository = messageRepository;
        this.eventPublisher = eventPublisher;
    }

    @Transactional
    public PrivateChat createPrivateChat(UUID creatorId, UUID otherUserId) {
        if (creatorId.equals(otherUserId)) {
            throw new IllegalArgumentException("Нельзя создать личный чат с самим собой");
        }
        User creator = getUser(creatorId);
        User other = getUser(otherUserId);

        Optional<Long> existingId = chatRepository.findPrivateChatId(creatorId, otherUserId);
        if (existingId.isPresent()) {
            return asPrivateChat(getChat(existingId.get()));
        }

        PrivateChat chat = new PrivateChat(0, creatorId, Instant.now());
        chat.addMember(creator, ChatRole.MEMBER);
        chat.addMember(other, ChatRole.MEMBER);
        PrivateChat created = asPrivateChat(chatRepository.create(chat));
        eventPublisher.chatUpdated(created.getId(), otherUserId);
        return created;
    }

    @Transactional
    public GroupChat createGroupChat(UUID ownerId, String title, int maxUsers) {
        User owner = getUser(ownerId);
        GroupChat chat = new GroupChat(0, ownerId, Instant.now(), title, maxUsers);
        chat.addMember(owner, ChatRole.OWNER);
        Chat saved = chatRepository.create(chat);
        if (!(saved instanceof GroupChat groupChat)) {
            throw new IllegalStateException("Репозиторий вернул чат неверного типа");
        }
        return groupChat;
    }

    @Transactional
    public RoomChat createRoom(UUID ownerId, String title, String description) {
        User owner = getUser(ownerId);
        RoomChat chat = new RoomChat(0, ownerId, Instant.now(), title, description);
        chat.addMember(owner, ChatRole.OWNER);
        Chat saved = chatRepository.create(chat);
        if (!(saved instanceof RoomChat roomChat)) {
            throw new IllegalStateException("Репозиторий вернул чат неверного типа");
        }
        return roomChat;
    }

    public Chat getChat(long chatId) {
        return chatRepository.findById(chatId)
                .orElseThrow(() -> new NotFoundException("Чат не найден"));
    }

    public Chat getChatForUser(long chatId, UUID userId) {
        Chat chat = getChat(chatId);
        requireMember(chat, userId);
        return chat;
    }

    public List<ChatMember> getMembers(long chatId, UUID userId) {
        return List.copyOf(getChatForUser(chatId, userId).getMembers());
    }

    public boolean isMember(long chatId, UUID userId) {
        return chatRepository.isMember(chatId, userId);
    }

    public List<ChatSummary> listForUser(UUID userId) {
        getUser(userId);
        return chatRepository.listForUser(userId);
    }

    public RoomPage listRooms(UUID userId, String search, int page, int size) {
        getUser(userId);
        int safeSize = Math.max(1, Math.min(size, 50));
        int safePage = Math.max(page, 0);
        List<RoomSummary> rooms = chatRepository.listRooms(userId, search, safePage * safeSize, safeSize);
        long total = chatRepository.countRooms(search);
        return new RoomPage(rooms, total, safePage, safeSize);
    }

    @Transactional
    public Chat renameChat(long chatId, UUID actorId, String title) {
        Chat chat = getChat(chatId);
        if (!(chat instanceof NamedChat namedChat)) {
            throw new IllegalArgumentException("Личный чат нельзя переименовать");
        }
        requireOwner(chat, actorId);
        namedChat.setTitle(title);
        chatRepository.updateTitle(chatId, namedChat.getTitle());
        eventPublisher.chatUpdatedToMembers(chatId);
        return chat;
    }

    @Transactional
    public RoomChat updateRoomDescription(long chatId, UUID actorId, String description) {
        Chat chat = getChat(chatId);
        requireOwner(chat, actorId);
        if (!(chat instanceof RoomChat roomChat)) {
            throw new IllegalArgumentException("Описание можно менять только у комнаты");
        }
        roomChat.setDescription(description);
        chatRepository.updateDescription(chatId, roomChat.getDescription());
        eventPublisher.chatUpdatedToMembers(chatId);
        return roomChat;
    }

    @Transactional
    public Chat updateChat(long chatId, UUID actorId, String title, String description) {
        Chat chat = getChat(chatId);
        if (chat.getType() == ChatType.PRIVATE) {
            throw new IllegalArgumentException("Личный чат нельзя изменить");
        }
        requireOwner(chat, actorId);
        if (title == null && description == null) {
            throw new IllegalArgumentException("Нечего обновлять: укажите title и/или description");
        }
        if (title != null) {
            if (!(chat instanceof NamedChat namedChat)) {
                throw new IllegalArgumentException("Этот чат нельзя переименовать");
            }
            namedChat.setTitle(title);
            chatRepository.updateTitle(chatId, namedChat.getTitle());
        }
        if (description != null) {
            if (!(chat instanceof RoomChat roomChat)) {
                throw new IllegalArgumentException("Описание можно менять только у комнаты");
            }
            roomChat.setDescription(description);
            chatRepository.updateDescription(chatId, roomChat.getDescription());
        }
        eventPublisher.chatUpdatedToMembers(chatId);
        return chat;
    }

    @Transactional
    public void deleteChat(long chatId, UUID actorId) {
        Chat chat = getChat(chatId);
        boolean privateChat = chat.getType() == ChatType.PRIVATE;
        if (privateChat) {
            requireMember(chat, actorId);
        } else {
            requireOwner(chat, actorId);
        }
        List<UUID> memberIds = chat.getUsers().stream()
                .map(User::getId)
                .toList();
        if (privateChat) {
            List<UUID> recipients = memberIds.stream()
                    .filter(id -> !id.equals(actorId))
                    .toList();
            eventPublisher.chatDeleted(recipients, chatId, "DELETED");
        } else {
            eventPublisher.chatDeleted(memberIds, chatId, "DELETED");
        }
        chatRepository.delete(chatId);
    }

    @Transactional
    public Chat addUserToChat(long chatId, UUID actorId, UUID userId) {
        Chat chat = getChat(chatId);
        if (chat.getType() == ChatType.PRIVATE) {
            throw new IllegalArgumentException("В личный чат нельзя добавить третьего участника");
        }
        requireOwner(chat, actorId);
        User user = getUser(userId);
        chat.addMember(user, ChatRole.MEMBER);
        try {
            chatRepository.addMember(chatId, userId, ChatRole.MEMBER);
        } catch (DuplicateKeyException e) {
            throw new ConflictException("Пользователь уже состоит в чате");
        }
        eventPublisher.chatUpdatedToMembers(chatId);
        return chat;
    }

    @Transactional
    public Chat removeUserFromChat(long chatId, UUID actorId, UUID userId) {
        Chat chat = getChat(chatId);
        if (chat.getType() == ChatType.PRIVATE) {
            throw new IllegalArgumentException("Из личного чата нельзя удалить участника");
        }
        requireOwner(chat, actorId);
        if (!chat.containsUser(userId)) {
            throw new NotFoundException("Пользователь не состоит в чате");
        }
        chat.removeMember(userId);
        chatRepository.removeMember(chatId, userId);
        eventPublisher.chatDeleted(List.of(userId), chatId, "KICKED");
        eventPublisher.chatUpdatedToMembers(chatId);
        return chat;
    }

    @Transactional
    public void leaveChat(long chatId, UUID userId) {
        Chat chat = getChat(chatId);
        requireMember(chat, userId);
        if (chat.getType() == ChatType.PRIVATE) {
            throw new IllegalArgumentException("Из личного чата нельзя выйти");
        }
        if (chat.isOwner(userId)) {
            throw new ForbiddenException("Владелец не может покинуть чат; чат можно только удалить");
        }
        chat.removeMember(userId);
        chatRepository.removeMember(chatId, userId);
        eventPublisher.chatDeleted(List.of(userId), chatId, "LEFT");
        eventPublisher.chatUpdatedToMembers(chatId);
    }

    @Transactional
    public Chat joinRoom(long chatId, UUID userId) {
        Chat chat = getChat(chatId);
        if (chat.getType() != ChatType.ROOM) {
            throw new IllegalArgumentException("Вступить можно только в комнату");
        }
        if (chat.containsUser(userId)) {
            return chat;
        }
        User user = getUser(userId);
        chat.addMember(user, ChatRole.MEMBER);
        chatRepository.addMember(chatId, userId, ChatRole.MEMBER);
        eventPublisher.chatUpdatedToMembers(chatId);
        return chat;
    }

    @Transactional
    public void banUser(long chatId, UUID actorId, UUID userId) {
        Chat chat = getChat(chatId);
        if (chat.getType() == ChatType.PRIVATE) {
            throw new IllegalArgumentException("Бан доступен только в группах и комнатах");
        }
        requireOwner(chat, actorId);
        getUser(userId);
        chat.banUser(userId);
        chatRepository.ban(chatId, userId);
        eventPublisher.chatUpdatedToMembers(chatId);
    }

    @Transactional
    public void unbanUser(long chatId, UUID actorId, UUID userId) {
        Chat chat = getChat(chatId);
        if (chat.getType() == ChatType.PRIVATE) {
            throw new IllegalArgumentException("Бан доступен только в группах и комнатах");
        }
        requireOwner(chat, actorId);
        if (!chat.isBanned(userId)) {
            throw new ConflictException("Пользователь не забанен в этом чате");
        }
        chat.unbanUser(userId);
        chatRepository.unban(chatId, userId);
        eventPublisher.chatUpdatedToMembers(chatId);
    }

    public List<User> getBannedUsers(long chatId, UUID actorId) {
        Chat chat = getChat(chatId);
        if (chat.getType() == ChatType.PRIVATE) {
            throw new IllegalArgumentException("Баны только для групп и комнат");
        }
        requireOwner(chat, actorId);
        return chatRepository.findBannedUsers(chatId);
    }

    public User requireTypingAllowed(long chatId, UUID userId) {
        Chat chat = getChat(chatId);
        requireMember(chat, userId);
        if (chat.isBanned(userId)) {
            throw new ForbiddenException("Пользователь забанен в этом чате");
        }
        return getUser(userId);
    }

    public boolean canType(long chatId, UUID userId) {
        return chatRepository.findById(chatId)
                .filter(chat -> chat.containsUser(userId) && !chat.isBanned(userId))
                .isPresent();
    }

    @Transactional
    public Message sendMessage(long chatId, UUID senderId, String text) {
        Chat chat = getChat(chatId);
        requireMember(chat, senderId);
        if (chat.isBanned(senderId)) {
            throw new ForbiddenException("Пользователь забанен и не может отправлять сообщения");
        }
        User sender = getUser(senderId);
        Message message = messageRepository.create(chatId, sender, text);
        List<UUID> recipients = chat.getUsers().stream()
                .map(User::getId)
                .filter(id -> !id.equals(senderId))
                .toList();
        eventPublisher.messageCreated(message, recipients);
        return message;
    }

    public MessagePage getMessages(long chatId, UUID userId, Long beforeId, Long afterId, int limit) {
        Chat chat = getChat(chatId);
        requireMember(chat, userId);
        if (beforeId != null && afterId != null) {
            throw new IllegalArgumentException("Нельзя одновременно указать before и after");
        }
        int safeLimit = Math.max(1, Math.min(limit, 100));
        List<Message> newestFirst = messageRepository.page(chatId, beforeId, afterId, safeLimit + 1);
        boolean hasMore = newestFirst.size() > safeLimit;
        List<Message> page = hasMore ? newestFirst.subList(0, safeLimit) : newestFirst;
        List<Message> ascending = new ArrayList<>(page);
        Collections.reverse(ascending);
        return new MessagePage(List.copyOf(ascending), hasMore);
    }

    public void markRead(long chatId, UUID userId, long messageId) {
        Chat chat = getChat(chatId);
        requireMember(chat, userId);
        Message message = messageRepository.findById(messageId)
                .orElseThrow(() -> new NotFoundException("Сообщение не найдено"));
        if (message.getChatId() != chatId) {
            throw new NotFoundException("Сообщение не найдено");
        }
        chatRepository.setLastRead(chatId, userId, messageId);
    }

    private PrivateChat asPrivateChat(Chat chat) {
        if (!(chat instanceof PrivateChat privateChat)) {
            throw new IllegalStateException("Репозиторий вернул чат неверного типа");
        }
        return privateChat;
    }

    private User getUser(UUID userId) {
        return userRepository.findById(userId)
                .orElseThrow(() -> new NotFoundException("Пользователь не найден"));
    }

    private void requireMember(Chat chat, UUID userId) {
        if (!chat.containsUser(userId)) {
            throw new ForbiddenException("Вы не участник этого чата");
        }
    }

    private void requireOwner(Chat chat, UUID userId) {
        if (!chat.isOwner(userId)) {
            throw new ForbiddenException("Действие доступно только владельцу чата");
        }
    }
}
