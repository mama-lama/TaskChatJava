package org.example.repository;

import org.example.AbstractIntegrationTest;
import org.example.model.User;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Transactional
class JdbcUserRepositoryTest extends AbstractIntegrationTest {

    @Autowired
    private UserRepository userRepository;

    @Test
    void createsAndFindsUserByUsername() {
        User created = createUser("ksu");

        User found = userRepository.findById(created.getId()).orElseThrow();
        assertThat(found.getUsername()).isEqualTo("ksu");
        assertThat(found.getEmail()).isEqualTo("ksu@test.local");
        assertThat(found.getDisplayName()).isEqualTo("Ксю");

        assertThat(userRepository.findAccountByUsername("ksu"))
                .get()
                .satisfies(account -> {
                    assertThat(account.user().getId()).isEqualTo(created.getId());
                    assertThat(account.passwordHash()).isEqualTo("{noop}");
                });
    }

    @Test
    void rejectsDuplicateUsername() {
        createUser("ksu");

        User duplicate = new User(UUID.randomUUID(), "ksu", "other@test.local", "Другой", Instant.now());
        assertThatThrownBy(() -> userRepository.create(duplicate, "{noop}"))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void searchesByUsernameAndDisplayName() {
        createUser("ksu", "Ксю");
        createUser("vlad", "Влад");
        createUser("garri", "Гарри");

        assertThat(userRepository.search("ks", 10))
                .extracting(User::getUsername)
                .containsExactly("ksu");

        assertThat(userRepository.search("гар", 10))
                .extracting(User::getUsername)
                .containsExactly("garri");

        assertThat(userRepository.search("", 2))
                .hasSize(2);
    }

    @Test
    void updatesDisplayName() {
        User user = createUser("ksu");

        userRepository.updateDisplayName(user.getId(), "Екатерина");

        assertThat(userRepository.findById(user.getId()))
                .get()
                .extracting(User::getDisplayName)
                .isEqualTo("Екатерина");
    }

    private User createUser(String username) {
        return createUser(username, "Ксю");
    }

    private User createUser(String username, String displayName) {
        User user = new User(
                UUID.randomUUID(),
                username,
                username + "@test.local",
                displayName,
                Instant.now()
        );
        return userRepository.create(user, "{noop}");
    }
}
