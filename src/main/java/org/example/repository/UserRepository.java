package org.example.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.example.model.User;
import org.example.model.UserAccount;

public interface UserRepository {

    User create(User user, String passwordHash);

    Optional<User> findById(UUID id);

    Optional<UserAccount> findAccountById(UUID id);

    Optional<UserAccount> findAccountByUsername(String username);

    boolean existsByUsername(String username);

    boolean existsByEmail(String email);

    List<User> search(String query, int limit);

    void updateDisplayName(UUID id, String displayName);
}
