package org.example.model;

import java.time.Instant;
import java.util.UUID;

public class GroupChat extends Chat implements NamedChat {
    public static final int MAX_MEMBERS_LIMIT = 500;

    private String title;
    private final int maxUsers;

    public GroupChat(long id, UUID ownerId, Instant createdAt, String title, int maxUsers) {
        super(id, ownerId, createdAt);
        if (maxUsers < 1 || maxUsers > MAX_MEMBERS_LIMIT) {
            throw new IllegalArgumentException(
                    "Максимальное число участников группы должно быть от 1 до " + MAX_MEMBERS_LIMIT);
        }
        this.maxUsers = maxUsers;
        setTitle(title);
    }

    @Override
    public ChatType getType() {
        return ChatType.GROUP;
    }

    @Override
    public String getTitle() {
        return title;
    }

    @Override
    public void setTitle(String title) {
        if (title == null || title.isBlank()) {
            throw new IllegalArgumentException("Название группы не может быть пустым");
        }
        if (title.trim().length() > 100) {
            throw new IllegalArgumentException("Название группы не может быть длиннее 100 символов");
        }
        this.title = title.trim();
    }

    @Override
    public String getDescription() {
        return null;
    }

    @Override
    public int getMinUsers() {
        return 1;
    }

    @Override
    public int getMaxUsers() {
        return maxUsers;
    }
}
