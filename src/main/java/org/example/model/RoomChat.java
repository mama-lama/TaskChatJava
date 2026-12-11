package org.example.model;

import java.time.Instant;
import java.util.UUID;

public class RoomChat extends Chat implements NamedChat {
    private String title;
    private String description;

    public RoomChat(long id, UUID ownerId, Instant createdAt, String title, String description) {
        super(id, ownerId, createdAt);
        setTitle(title);
        setDescription(description);
    }

    @Override
    public ChatType getType() {
        return ChatType.ROOM;
    }

    @Override
    public String getTitle() {
        return title;
    }

    @Override
    public void setTitle(String title) {
        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("Название комнаты не может быть пустым");
        }
        if (title.trim().length() > 100) {
            throw new IllegalArgumentException("Название комнаты не может быть длиннее 100 символов");
        }
        this.title = title.trim();
    }

    @Override
    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        if (description == null || description.isBlank()) {
            this.description = null;
            return;
        }
        if (description.trim().length() > 500) {
            throw new IllegalArgumentException("Описание комнаты не может быть длиннее 500 символов");
        }
        this.description = description.trim();
    }

    @Override
    public int getMinUsers() {
        return 0;
    }

    @Override
    public int getMaxUsers() {
        return Integer.MAX_VALUE;
    }
}
