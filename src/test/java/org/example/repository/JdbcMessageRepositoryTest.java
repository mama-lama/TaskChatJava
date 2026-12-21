package org.example.repository;

import org.example.AbstractIntegrationTest;
import org.example.model.ChatRole;
import org.example.model.Message;
import org.example.model.PrivateChat;
import org.example.model.User;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@Transactional
class JdbcMessageRepositoryTest extends AbstractIntegrationTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ChatRepository chatRepository;

    @Autowired
    private MessageRepository messageRepository;

    private PrivateChat chat;
    private User alice;

    @BeforeEach
    void setUp() {
        alice = createUser("alice");
        User bob = createUser("bob");
        chat = new PrivateChat(0, alice.getId(), Instant.now());
        chat.addMember(alice, ChatRole.OWNER);
        chat.addMember(bob, ChatRole.MEMBER);
        chat = (PrivateChat) chatRepository.create(chat);
    }

    @Test
    void createsAndFindsMessage() {
        Message message = messageRepository.create(chat.getId(), alice, "hello");

        assertThat(message.getId()).isPositive();
        assertThat(message.getChatId()).isEqualTo(chat.getId());

        Message loaded = messageRepository.findById(message.getId()).orElseThrow();
        assertThat(loaded.getText()).isEqualTo("hello");
        assertThat(loaded.getSender().getUsername()).isEqualTo("alice");
        assertThat(loaded.isDeleted()).isFalse();
    }

    @Test
    void pagesNewestFirstWithBeforeAndAfter() {
        List<Message> created = new ArrayList<>();
        for (int i = 1; i <= 5; i++) {
            created.add(messageRepository.create(chat.getId(), alice, "m" + i));
        }
        long secondId = created.get(1).getId();
        long thirdId = created.get(2).getId();
        long fifthId = created.get(4).getId();

        assertThat(texts(messageRepository.page(chat.getId(), null, null, 2)))
                .containsExactly("m5", "m4");
        assertThat(texts(messageRepository.page(chat.getId(), fifthId, null, 2)))
                .containsExactly("m4", "m3");
        assertThat(texts(messageRepository.page(chat.getId(), null, thirdId, 2)))
                .containsExactly("m5", "m4");
        assertThat(messageRepository.page(chat.getId(), null, fifthId, 2)).isEmpty();
    }

    @Test
    void softDeleteHidesMessageFromPagesAndLastMessage() {
        Message first = messageRepository.create(chat.getId(), alice, "first");
        Message second = messageRepository.create(chat.getId(), alice, "second");

        messageRepository.softDelete(second.getId());

        assertThat(texts(messageRepository.page(chat.getId(), null, null, 10)))
                .containsExactly("first");
        assertThat(messageRepository.findLastMessage(chat.getId()))
                .get()
                .extracting(preview -> preview.id())
                .isEqualTo(first.getId());
        assertThat(messageRepository.findById(second.getId()).orElseThrow().isDeleted()).isTrue();
    }

    private List<String> texts(List<Message> messages) {
        return messages.stream().map(Message::getText).toList();
    }

    private User createUser(String username) {
        User user = new User(
                UUID.randomUUID(),
                username,
                username + "@test.local",
                username,
                Instant.now()
        );
        return userRepository.create(user, "{noop}");
    }
}
