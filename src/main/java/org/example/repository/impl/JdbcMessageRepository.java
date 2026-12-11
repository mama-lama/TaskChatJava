package org.example.repository.impl;

import org.example.model.Message;
import org.example.model.User;
import org.example.repository.MessageRepository;
import org.example.repository.view.MessagePreview;
import org.example.repository.view.UserPreview;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Repository
public class JdbcMessageRepository implements MessageRepository {

    private static final String SELECT_MESSAGE = """
            SELECT m.id AS message_id,
                   m.chat_id,
                   m.text AS message_text,
                   m.created_at AS message_created_at,
                   m.edited_at,
                   m.deleted_at,
                   u.id,
                   u.username,
                   u.email,
                   u.display_name,
                   u.created_at
            FROM messages m
            JOIN users u ON u.id = m.sender_id
            """;

    private static final RowMapper<Message> MESSAGE_MAPPER = (rs, rowNum) -> new Message(
            rs.getLong("message_id"),
            rs.getLong("chat_id"),
            UserRowMapper.INSTANCE.mapRow(rs, rowNum),
            rs.getString("message_text"),
            rs.getObject("message_created_at", OffsetDateTime.class).toInstant(),
            instant(rs.getObject("edited_at", OffsetDateTime.class)),
            instant(rs.getObject("deleted_at", OffsetDateTime.class))
    );

    private final JdbcClient jdbc;

    public JdbcMessageRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Message create(long chatId, User sender, String text) {
        Message message = new Message(0, chatId, sender, text, Instant.now());
        Identity identity = jdbc.sql("""
                        INSERT INTO messages (chat_id, sender_id, text)
                        VALUES (:chatId, :senderId, :text)
                        RETURNING id, created_at
                        """)
                .param("chatId", chatId)
                .param("senderId", sender.getId())
                .param("text", message.getText())
                .query((rs, rowNum) -> new Identity(
                        rs.getLong("id"),
                        rs.getObject("created_at", OffsetDateTime.class).toInstant()))
                .single();
        message.assignIdentity(identity.id(), identity.createdAt());
        return message;
    }

    @Override
    public Optional<Message> findById(long messageId) {
        return jdbc.sql(SELECT_MESSAGE + " WHERE m.id = :id")
                .param("id", messageId)
                .query(MESSAGE_MAPPER)
                .optional();
    }

    @Override
    public List<Message> page(long chatId, Long beforeId, Long afterId, int limit) {
        StringBuilder sql = new StringBuilder(SELECT_MESSAGE)
                .append(" WHERE m.chat_id = :chatId AND m.deleted_at IS NULL");
        if (beforeId != null) {
            sql.append(" AND m.id < :beforeId");
        }
        if (afterId != null) {
            sql.append(" AND m.id > :afterId");
        }
        sql.append(" ORDER BY m.id DESC LIMIT :limit");

        var spec = jdbc.sql(sql.toString())
                .param("chatId", chatId)
                .param("limit", limit);
        if (beforeId != null) {
            spec = spec.param("beforeId", beforeId);
        }
        if (afterId != null) {
            spec = spec.param("afterId", afterId);
        }
        return spec.query(MESSAGE_MAPPER).list();
    }

    @Override
    public void updateText(long messageId, String text) {
        jdbc.sql("""
                        UPDATE messages
                           SET text = :text, edited_at = now()
                         WHERE id = :id AND deleted_at IS NULL
                        """)
                .param("text", text)
                .param("id", messageId)
                .update();
    }

    @Override
    public void softDelete(long messageId) {
        jdbc.sql("""
                        UPDATE messages
                           SET deleted_at = now()
                         WHERE id = :id AND deleted_at IS NULL
                        """)
                .param("id", messageId)
                .update();
    }

    @Override
    public Optional<MessagePreview> findLastMessage(long chatId) {
        return jdbc.sql("""
                        SELECT m.id AS message_id,
                               m.text AS message_text,
                               m.created_at AS message_created_at,
                               u.id,
                               u.username,
                               u.display_name
                        FROM messages m
                        JOIN users u ON u.id = m.sender_id
                        WHERE m.chat_id = :chatId AND m.deleted_at IS NULL
                        ORDER BY m.id DESC
                        LIMIT 1
                        """)
                .param("chatId", chatId)
                .query((rs, rowNum) -> new MessagePreview(
                        rs.getLong("message_id"),
                        new UserPreview(
                                rs.getObject("id", UUID.class),
                                rs.getString("username"),
                                rs.getString("display_name")
                        ),
                        rs.getString("message_text"),
                        rs.getObject("message_created_at", OffsetDateTime.class).toInstant()
                ))
                .optional();
    }

    private static Instant instant(OffsetDateTime value) {
        return value == null ? null : value.toInstant();
    }

    private record Identity(long id, Instant createdAt) {
    }
}
