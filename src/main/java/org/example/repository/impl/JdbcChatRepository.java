package org.example.repository.impl;

import org.example.model.Chat;
import org.example.model.ChatMember;
import org.example.model.ChatRole;
import org.example.model.ChatType;
import org.example.model.GroupChat;
import org.example.model.PrivateChat;
import org.example.model.RoomChat;
import org.example.model.User;
import org.example.repository.ChatRepository;
import org.example.repository.view.ChatSummary;
import org.example.repository.view.MessagePreview;
import org.example.repository.view.RoomSummary;
import org.example.repository.view.UserPreview;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class JdbcChatRepository implements ChatRepository {

    private static final String INSERT_CHAT = """
            INSERT INTO chats (type, title, description, owner_id, max_users, private_key)
            VALUES (:type, CAST(:title AS VARCHAR), CAST(:description AS VARCHAR),
                    :ownerId, CAST(:maxUsers AS INTEGER), CAST(:privateKey AS VARCHAR))
            RETURNING id, created_at
            """;

    private static final String INSERT_PRIVATE_CHAT = """
            INSERT INTO chats (type, title, description, owner_id, max_users, private_key)
            VALUES (:type, CAST(:title AS VARCHAR), CAST(:description AS VARCHAR),
                    :ownerId, CAST(:maxUsers AS INTEGER), CAST(:privateKey AS VARCHAR))
            ON CONFLICT (private_key) DO NOTHING
            RETURNING id, created_at
            """;

    private static final RowMapper<ChatRow> CHAT_ROW_MAPPER = (rs, rowNum) -> new ChatRow(
            rs.getLong("id"),
            ChatType.valueOf(rs.getString("type")),
            rs.getString("title"),
            rs.getString("description"),
            rs.getObject("owner_id", UUID.class),
            rs.getObject("max_users", Integer.class),
            rs.getObject("created_at", OffsetDateTime.class).toInstant()
    );

    private static final RowMapper<Identity> IDENTITY_MAPPER = (rs, rowNum) -> new Identity(
            rs.getLong("id"),
            rs.getObject("created_at", OffsetDateTime.class).toInstant()
    );

    private static final RowMapper<ChatSummary> CHAT_SUMMARY_MAPPER = (rs, rowNum) -> {
        ChatType type = ChatType.valueOf(rs.getString("type"));
        Long lastMessageId = rs.getObject("last_id", Long.class);
        MessagePreview lastMessage = null;
        if (lastMessageId != null) {
            lastMessage = new MessagePreview(
                    lastMessageId,
                    preview(rs, "last_sender_"),
                    rs.getString("last_text"),
                    rs.getObject("last_at", OffsetDateTime.class).toInstant()
            );
        }
        return new ChatSummary(
                rs.getLong("id"),
                type,
                rs.getString("title"),
                rs.getString("description"),
                type == ChatType.PRIVATE ? null : rs.getObject("owner_id", UUID.class),
                rs.getObject("created_at", OffsetDateTime.class).toInstant(),
                rs.getInt("member_count"),
                rs.getInt("unread_count"),
                lastMessage,
                type == ChatType.PRIVATE ? preview(rs, "peer_") : null
        );
    };

    private static final String CHAT_SUMMARY_SELECT = """
            SELECT c.id, c.type, c.title, c.description, c.owner_id, c.created_at,
                   (SELECT count(*) FROM chat_members x WHERE x.chat_id = c.id) AS member_count,
                   cm.last_read_message_id,
                   lm.id AS last_id,
                   lm.text AS last_text,
                   lm.created_at AS last_at,
                   lu.id AS last_sender_id,
                   lu.username AS last_sender_username,
                   lu.display_name AS last_sender_display_name,
                   peer.id AS peer_id,
                   peer.username AS peer_username,
                   peer.display_name AS peer_display_name,
                   (SELECT count(*)
                      FROM messages m
                     WHERE m.chat_id = c.id
                       AND m.deleted_at IS NULL
                       AND m.id > COALESCE(cm.last_read_message_id, 0)
                       AND m.sender_id <> :userId) AS unread_count
            FROM chats c
            JOIN chat_members cm ON cm.chat_id = c.id AND cm.user_id = :userId
            LEFT JOIN LATERAL (
                SELECT m.id, m.text, m.created_at, m.sender_id
                FROM messages m
                WHERE m.chat_id = c.id AND m.deleted_at IS NULL
                ORDER BY m.id DESC
                LIMIT 1
            ) lm ON true
            LEFT JOIN users lu ON lu.id = lm.sender_id
            LEFT JOIN LATERAL (
                SELECT u.id, u.username, u.display_name
                FROM chat_members cm2
                JOIN users u ON u.id = cm2.user_id
                WHERE cm2.chat_id = c.id AND cm2.user_id <> :userId
                ORDER BY cm2.joined_at
                LIMIT 1
            ) peer ON true
            WHERE c.type IN ('PRIVATE', 'GROUP', 'ROOM')
            """;

    private static final RowMapper<RoomSummary> ROOM_SUMMARY_MAPPER = (rs, rowNum) -> new RoomSummary(
            rs.getLong("id"),
            rs.getString("title"),
            rs.getString("description"),
            rs.getObject("owner_id", UUID.class),
            rs.getObject("created_at", OffsetDateTime.class).toInstant(),
            rs.getInt("member_count"),
            rs.getBoolean("is_member")
    );

    private final JdbcClient jdbc;

    public JdbcChatRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Transactional
    public Chat create(Chat chat) {
        boolean privateChat = chat.getType() == ChatType.PRIVATE;
        Integer maxUsers = chat.getType() == ChatType.GROUP ? chat.getMaxUsers() : null;
        String title = privateChat ? null : chat.getTitle();
        String description = privateChat ? null : chat.getDescription();
        String privateKey = chat instanceof PrivateChat privateChatEntity
                ? privateChatEntity.privateKey()
                : null;

        Optional<Identity> inserted = jdbc.sql(privateChat ? INSERT_PRIVATE_CHAT : INSERT_CHAT)
                .param("type", chat.getType().name())
                .param("title", title)
                .param("description", description)
                .param("ownerId", chat.getOwnerId())
                .param("maxUsers", maxUsers)
                .param("privateKey", privateKey)
                .query(IDENTITY_MAPPER)
                .optional();

        if (inserted.isEmpty()) {
            // Another request created the same private chat a moment earlier.
            long existingId = jdbc.sql("SELECT id FROM chats WHERE private_key = :privateKey")
                    .param("privateKey", privateKey)
                    .query((rs, rowNum) -> rs.getLong("id"))
                    .single();
            return findById(existingId).orElseThrow(
                    () -> new IllegalStateException("Не удалось загрузить существующий личный чат"));
        }

        chat.assignIdentity(inserted.get().id(), inserted.get().createdAt());
        for (ChatMember member : chat.getMembers()) {
            insertMember(chat.getId(), member.user().getId(), member.role(), member.joinedAt());
        }
        for (UUID bannedUserId : chat.getBannedUserIds()) {
            ban(chat.getId(), bannedUserId);
        }
        return chat;
    }

    @Override
    public Optional<Chat> findById(long chatId) {
        Optional<ChatRow> row = jdbc.sql("""
                        SELECT id, type, title, description, owner_id, max_users, created_at
                        FROM chats
                        WHERE id = :id
                        """)
                .param("id", chatId)
                .query(CHAT_ROW_MAPPER)
                .optional();
        if (row.isEmpty()) {
            return Optional.empty();
        }

        Chat chat = instantiate(row.get());
        for (ChatMember member : findMembers(chatId)) {
            chat.addMember(member.user(), member.role(), member.joinedAt());
        }
        for (UUID bannedUserId : findBannedUserIds(chatId)) {
            if (chat.containsUser(bannedUserId) && !chat.isOwner(bannedUserId)) {
                chat.banUser(bannedUserId);
            }
        }
        return Optional.of(chat);
    }

    @Override
    public Optional<Long> findPrivateChatId(UUID firstUserId, UUID secondUserId) {
        String privateKey = PrivateChat.keyFor(firstUserId, secondUserId);
        return jdbc.sql("SELECT id FROM chats WHERE private_key = :privateKey")
                .param("privateKey", privateKey)
                .query((rs, rowNum) -> rs.getLong("id"))
                .optional();
    }

    @Override
    public List<ChatSummary> listForUser(UUID userId) {
        return jdbc.sql(CHAT_SUMMARY_SELECT + """
                        ORDER BY COALESCE(lm.created_at, c.created_at) DESC
                        """)
                .param("userId", userId)
                .query(CHAT_SUMMARY_MAPPER)
                .list();
    }

    @Override
    public Optional<ChatSummary> findSummaryForUser(long chatId, UUID userId) {
        return jdbc.sql(CHAT_SUMMARY_SELECT + """
                        AND c.id = :chatId
                        """)
                .param("userId", userId)
                .param("chatId", chatId)
                .query(CHAT_SUMMARY_MAPPER)
                .optional();
    }

    @Override
    public List<Long> findChatIdsForUser(UUID userId) {
        return jdbc.sql("""
                        SELECT chat_id
                        FROM chat_members
                        WHERE user_id = :userId
                        ORDER BY chat_id
                        """)
                .param("userId", userId)
                .query(Long.class)
                .list();
    }

    @Override
    public List<RoomSummary> listRooms(UUID userId, String search, int offset, int limit) {
        String normalizedSearch = search == null ? "" : search.trim();
        return jdbc.sql("""
                        SELECT c.id, c.title, c.description, c.owner_id, c.created_at,
                               (SELECT count(*) FROM chat_members x WHERE x.chat_id = c.id) AS member_count,
                               (cm.user_id IS NOT NULL) AS is_member
                        FROM chats c
                        LEFT JOIN chat_members cm ON cm.chat_id = c.id AND cm.user_id = :userId
                        WHERE c.type = 'ROOM'
                          AND (:search = ''
                               OR c.title ILIKE '%' || :search || '%'
                               OR c.description ILIKE '%' || :search || '%')
                        ORDER BY c.created_at DESC
                        LIMIT :limit OFFSET :offset
                        """)
                .param("userId", userId)
                .param("search", normalizedSearch)
                .param("limit", limit)
                .param("offset", offset)
                .query(ROOM_SUMMARY_MAPPER)
                .list();
    }

    @Override
    public long countRooms(String search) {
        String normalizedSearch = search == null ? "" : search.trim();
        return jdbc.sql("""
                        SELECT count(*)
                        FROM chats c
                        WHERE c.type = 'ROOM'
                          AND (:search = ''
                               OR c.title ILIKE '%' || :search || '%'
                               OR c.description ILIKE '%' || :search || '%')
                        """)
                .param("search", normalizedSearch)
                .query(Long.class)
                .single();
    }

    @Override
    public void updateTitle(long chatId, String title) {
        jdbc.sql("UPDATE chats SET title = :title WHERE id = :id")
                .param("title", title)
                .param("id", chatId)
                .update();
    }

    @Override
    public void updateDescription(long chatId, String description) {
        jdbc.sql("UPDATE chats SET description = CAST(:description AS VARCHAR) WHERE id = :id")
                .param("description", description)
                .param("id", chatId)
                .update();
    }

    @Override
    public void delete(long chatId) {
        jdbc.sql("DELETE FROM chats WHERE id = :id")
                .param("id", chatId)
                .update();
    }

    @Override
    public List<ChatMember> findMembers(long chatId) {
        return jdbc.sql("""
                        SELECT u.id, u.username, u.email, u.display_name, u.created_at,
                               cm.role, cm.joined_at
                        FROM chat_members cm
                        JOIN users u ON u.id = cm.user_id
                        WHERE cm.chat_id = :chatId
                        ORDER BY cm.joined_at, u.username
                        """)
                .param("chatId", chatId)
                .query((rs, rowNum) -> new ChatMember(
                        UserRowMapper.INSTANCE.mapRow(rs, rowNum),
                        ChatRole.valueOf(rs.getString("role")),
                        rs.getObject("joined_at", OffsetDateTime.class).toInstant()
                ))
                .list();
    }

    @Override
    public boolean isMember(long chatId, UUID userId) {
        return jdbc.sql("""
                        SELECT EXISTS (
                            SELECT 1 FROM chat_members WHERE chat_id = :chatId AND user_id = :userId
                        )
                        """)
                .param("chatId", chatId)
                .param("userId", userId)
                .query(Boolean.class)
                .single();
    }

    @Override
    public void addMember(long chatId, UUID userId, ChatRole role) {
        jdbc.sql("""
                        INSERT INTO chat_members (chat_id, user_id, role, joined_at)
                        VALUES (:chatId, :userId, :role, now())
                        """)
                .param("chatId", chatId)
                .param("userId", userId)
                .param("role", role.name())
                .update();
    }

    @Override
    @Transactional
    public void removeMember(long chatId, UUID userId) {
        jdbc.sql("DELETE FROM chat_bans WHERE chat_id = :chatId AND user_id = :userId")
                .param("chatId", chatId)
                .param("userId", userId)
                .update();
        jdbc.sql("DELETE FROM chat_members WHERE chat_id = :chatId AND user_id = :userId")
                .param("chatId", chatId)
                .param("userId", userId)
                .update();
    }

    @Override
    public void setLastRead(long chatId, UUID userId, long messageId) {
        jdbc.sql("""
                        UPDATE chat_members
                           SET last_read_message_id = :messageId
                         WHERE chat_id = :chatId AND user_id = :userId
                        """)
                .param("messageId", messageId)
                .param("chatId", chatId)
                .param("userId", userId)
                .update();
    }

    @Override
    public void ban(long chatId, UUID userId) {
        jdbc.sql("""
                        INSERT INTO chat_bans (chat_id, user_id)
                        VALUES (:chatId, :userId)
                        ON CONFLICT DO NOTHING
                        """)
                .param("chatId", chatId)
                .param("userId", userId)
                .update();
    }

    @Override
    public void unban(long chatId, UUID userId) {
        jdbc.sql("DELETE FROM chat_bans WHERE chat_id = :chatId AND user_id = :userId")
                .param("chatId", chatId)
                .param("userId", userId)
                .update();
    }

    @Override
    public List<User> findBannedUsers(long chatId) {
        return jdbc.sql("""
                        SELECT u.id, u.username, u.email, u.display_name, u.created_at
                        FROM chat_bans b
                        JOIN users u ON u.id = b.user_id
                        WHERE b.chat_id = :chatId
                        ORDER BY b.banned_at, u.username
                        """)
                .param("chatId", chatId)
                .query(UserRowMapper.INSTANCE)
                .list();
    }

    private void insertMember(long chatId, UUID userId, ChatRole role, Instant joinedAt) {
        jdbc.sql("""
                        INSERT INTO chat_members (chat_id, user_id, role, joined_at)
                        VALUES (:chatId, :userId, :role, :joinedAt)
                        """)
                .param("chatId", chatId)
                .param("userId", userId)
                .param("role", role.name())
                .param("joinedAt", OffsetDateTime.ofInstant(joinedAt, java.time.ZoneOffset.UTC))
                .update();
    }

    private List<UUID> findBannedUserIds(long chatId) {
        return jdbc.sql("SELECT user_id FROM chat_bans WHERE chat_id = :chatId")
                .param("chatId", chatId)
                .query((rs, rowNum) -> rs.getObject("user_id", UUID.class))
                .list();
    }

    private Chat instantiate(ChatRow row) {
        return switch (row.type()) {
            case PRIVATE -> new PrivateChat(row.id(), row.ownerId(), row.createdAt());
            case GROUP -> new GroupChat(
                    row.id(), row.ownerId(), row.createdAt(), row.title(),
                    row.maxUsers() == null ? 1 : row.maxUsers()
            );
            case ROOM -> new RoomChat(
                    row.id(), row.ownerId(), row.createdAt(), row.title(), row.description()
            );
        };
    }

    private static UserPreview preview(ResultSet rs, String prefix) throws SQLException {
        UUID id = rs.getObject(prefix + "id", UUID.class);
        if (id == null) {
            return null;
        }
        return new UserPreview(
                id,
                rs.getString(prefix + "username"),
                rs.getString(prefix + "display_name")
        );
    }

    private record ChatRow(
            long id,
            ChatType type,
            String title,
            String description,
            UUID ownerId,
            Integer maxUsers,
            Instant createdAt
    ) {
    }

    private record Identity(long id, Instant createdAt) {
    }
}
