package org.example.model;

import java.util.Objects;

public record UserAccount(User user, String passwordHash) {

    public UserAccount {
        Objects.requireNonNull(user, "user");
        Objects.requireNonNull(passwordHash, "passwordHash");
    }
}
