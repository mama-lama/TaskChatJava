package org.example.model;

import java.time.Instant;
import java.util.Objects;

public class Message {
    public static final int MAX_TEXT_LENGTH = 4000;

    private long id;
    private final long chatId;
    private final User sender;
    private Instant createdAt;
    private String text;
    private Instant editedAt;
    private Instant deletedAt;

    public Message(long id, long chatId, User sender, String text, Instant createdAt) {
        this(id, chatId, sender, text, createdAt, null, null);
    }

    public Message(long id, long chatId, User sender, String text, Instant createdAt,
                   Instant editedAt, Instant deletedAt) {
        if (chatId <= 0) {
            throw new IllegalArgumentException("Сообщение должно принадлежать чату");
        }
        this.id = id;
        this.chatId = chatId;
        this.sender = Objects.requireNonNull(sender, "sender");
        this.createdAt = Objects.requireNonNull(createdAt, "createdAt");
        this.editedAt = editedAt;
        this.deletedAt = deletedAt;
        setText(text);
    }

    public void assignIdentity(long id, Instant createdAt) {
        this.id = id;
        this.createdAt = createdAt;
    }

    public long getId() {
        return id;
    }

    public long getChatId() {
        return chatId;
    }

    public User getSender() {
        return sender;
    }

    public String getText() {
        return text;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getEditedAt() {
        return editedAt;
    }

    public Instant getDeletedAt() {
        return deletedAt;
    }

    public boolean isDeleted() {
        return deletedAt != null;
    }

    public void edit(String newText) {
        if (isDeleted()) {
            throw new IllegalStateException("Нельзя редактировать удалённое сообщение");
        }
        setText(newText);
        this.editedAt = Instant.now();
    }

    public void softDelete() {
        if (!isDeleted()) {
            this.deletedAt = Instant.now();
        }
    }

    private void setText(String text) {
        if (text == null || text.isBlank()) {
            throw new IllegalArgumentException("Текст сообщения не может быть пустым");
        }
        if (text.length() > MAX_TEXT_LENGTH) {
            throw new IllegalArgumentException(
                    "Текст сообщения не может быть длиннее " + MAX_TEXT_LENGTH + " символов");
        }
        this.text = text.trim();
    }
}
