package org.example.repository.impl;

import org.example.model.User;
import org.example.model.UserAccount;
import org.example.repository.UserRepository;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

@Repository
public class JdbcUserRepository implements UserRepository {

    private static final RowMapper<UserAccount> ACCOUNT_MAPPER = (rs, rowNum) ->
            new UserAccount(
                    UserRowMapper.INSTANCE.mapRow(rs, rowNum),
                    rs.getString("password_hash")
            );

    private final JdbcClient jdbc;

    public JdbcUserRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public User create(User user, String passwordHash) {
        jdbc.sql("""
                        INSERT INTO users (id, username, email, password_hash, display_name, created_at)
                        VALUES (:id, :username, :email, :passwordHash, :displayName, :createdAt)
                        """)
                .param("id", user.getId())
                .param("username", user.getUsername())
                .param("email", user.getEmail())
                .param("passwordHash", passwordHash)
                .param("displayName", user.getDisplayName())
                .param("createdAt", OffsetDateTime.ofInstant(user.getCreatedAt(), ZoneOffset.UTC))
                .update();
        return user;
    }

    @Override
    public Optional<User> findById(UUID id) {
        return jdbc.sql("""
                        SELECT id, username, email, display_name, created_at
                        FROM users
                        WHERE id = :id
                        """)
                .param("id", id)
                .query(UserRowMapper.INSTANCE)
                .optional();
    }

    @Override
    public Optional<UserAccount> findAccountById(UUID id) {
        return jdbc.sql("""
                        SELECT id, username, email, display_name, created_at, password_hash
                        FROM users
                        WHERE id = :id
                        """)
                .param("id", id)
                .query(ACCOUNT_MAPPER)
                .optional();
    }

    @Override
    public Optional<UserAccount> findAccountByUsername(String username) {
        return jdbc.sql("""
                        SELECT id, username, email, display_name, created_at, password_hash
                        FROM users
                        WHERE username = :username
                        """)
                .param("username", username)
                .query(ACCOUNT_MAPPER)
                .optional();
    }

    @Override
    public boolean existsByUsername(String username) {
        return jdbc.sql("""
                        SELECT EXISTS (SELECT 1 FROM users WHERE username = :username)
                        """)
                .param("username", username)
                .query(Boolean.class)
                .single();
    }

    @Override
    public boolean existsByEmail(String email) {
        return jdbc.sql("""
                        SELECT EXISTS (SELECT 1 FROM users WHERE email = :email)
                        """)
                .param("email", email)
                .query(Boolean.class)
                .single();
    }

    @Override
    public List<User> search(String query, int limit) {
        String normalized = query == null ? "" : query.trim().toLowerCase(Locale.ROOT);
        return jdbc.sql("""
                        SELECT id, username, email, display_name, created_at
                        FROM users
                        WHERE :query = ''
                           OR username LIKE :query || '%'
                           OR lower(display_name) LIKE '%' || :query || '%'
                        ORDER BY username
                        LIMIT :limit
                        """)
                .param("query", normalized)
                .param("limit", limit)
                .query(UserRowMapper.INSTANCE)
                .list();
    }

    @Override
    public void updateDisplayName(UUID id, String displayName) {
        jdbc.sql("UPDATE users SET display_name = :displayName WHERE id = :id")
                .param("displayName", displayName)
                .param("id", id)
                .update();
    }
}
