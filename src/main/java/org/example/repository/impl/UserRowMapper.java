package org.example.repository.impl;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.UUID;

import org.example.model.User;
import org.springframework.jdbc.core.RowMapper;

final class UserRowMapper implements RowMapper<User> {

    static final UserRowMapper INSTANCE = new UserRowMapper();

    private UserRowMapper() {
    }

    @Override
    public User mapRow(ResultSet rs, int rowNum) throws SQLException {
        return new User(
                rs.getObject("id", UUID.class),
                rs.getString("username"),
                rs.getString("email"),
                rs.getString("display_name"),
                rs.getObject("created_at", OffsetDateTime.class).toInstant()
        );
    }
}
