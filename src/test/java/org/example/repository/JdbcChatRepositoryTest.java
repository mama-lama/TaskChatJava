package org.example.repository;

import org.example.AbstractIntegrationTest;
import org.example.model.Chat;
import org.example.model.ChatRole;
import org.example.model.ChatType;
import org.example.model.GroupChat;
import org.example.model.Message;
import org.example.model.PrivateChat;
import org.example.model.RoomChat;
import org.example.model.User;
import org.example.repository.view.ChatSummary;
import org.example.repository.view.RoomSummary;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

@Transactional
class JdbcChatRepositoryTest extends AbstractIntegrationTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private ChatRepository chatRepository;

    @Autowired
    private MessageRepository messageRepository;

    @Autowired
    private org.springframework.jdbc.core.simple.JdbcClient jdbc;

    @Test
    void createsPrivateChatAndFindsItByPair() {
        User alice = createUser("alice");
        User bob = createUser("bob");

        PrivateChat chat = createPrivateChat(alice, bob);

        assertThat(chat.getId()).isPositive();
        assertThat(chat.getType()).isEqualTo(ChatType.PRIVATE);
        assertThat(chat.getMembers()).hasSize(2);

        Chat loaded = chatRepository.findById(chat.getId()).orElseThrow();
        assertThat(loaded.getType()).isEqualTo(ChatType.PRIVATE);
        assertThat(loaded.isOwner(alice.getId())).isFalse();
        assertThat(loaded.isOwner(bob.getId())).isFalse();
        assertThat(loaded.getMembers()).allMatch(member -> member.role() == ChatRole.MEMBER);
        assertThat(loaded.getUsers()).extracting(User::getUsername)
                .containsExactlyInAnyOrder("alice", "bob");
        assertThat(chatRepository.findPrivateChatId(alice.getId(), bob.getId()))
                .contains(chat.getId());
        assertThat(chatRepository.findPrivateChatId(bob.getId(), alice.getId()))
                .contains(chat.getId());
    }

    @Test
    void duplicatePrivateChatReturnsExistingOne() {
        User alice = createUser("alice");
        User bob = createUser("bob");

        PrivateChat first = createPrivateChat(alice, bob);
        PrivateChat second = createPrivateChat(bob, alice);

        assertThat(second.getId()).isEqualTo(first.getId());
    }

    @Test
    void groupChatRoundTrip() {
        User alice = createUser("alice");
        User bob = createUser("bob");

        GroupChat chat = new GroupChat(0, alice.getId(), Instant.now(), "Team", 5);
        chat.addMember(alice, ChatRole.OWNER);
        chat.addMember(bob, ChatRole.MEMBER);
        GroupChat saved = (GroupChat) chatRepository.create(chat);

        Chat loaded = chatRepository.findById(saved.getId()).orElseThrow();
        assertThat(loaded.getType()).isEqualTo(ChatType.GROUP);
        assertThat(loaded.getTitle()).isEqualTo("Team");
        assertThat(loaded.getMaxUsers()).isEqualTo(5);
        assertThat(loaded.getMembers()).hasSize(2);
        assertThat(loaded.findMember(alice.getId())).get()
                .extracting(member -> member.role())
                .isEqualTo(ChatRole.OWNER);
    }

    @Test
    void chatListShowsLastMessageAndUnreadCount() {
        User alice = createUser("alice");
        User bob = createUser("bob");
        PrivateChat chat = createPrivateChat(alice, bob);

        Message message = messageRepository.create(chat.getId(), bob, "hello");

        List<ChatSummary> chats = chatRepository.listForUser(alice.getId());
        assertThat(chats).hasSize(1);
        ChatSummary summary = chats.get(0);
        assertThat(summary.type()).isEqualTo(ChatType.PRIVATE);
        assertThat(summary.unreadCount()).isEqualTo(1);
        assertThat(summary.lastMessage()).isNotNull();
        assertThat(summary.lastMessage().text()).isEqualTo("hello");
        assertThat(summary.peer().username()).isEqualTo("bob");

        chatRepository.setLastRead(chat.getId(), alice.getId(), message.getId());

        assertThat(chatRepository.listForUser(alice.getId()).get(0).unreadCount()).isZero();
    }

    @Test
    void roomsListTracksMembershipAndSearch() {
        User alice = createUser("alice");
        User bob = createUser("bob");

        RoomChat room = new RoomChat(0, alice.getId(), Instant.now(), "Java Talks", "About Java");
        room.addMember(alice, ChatRole.OWNER);
        RoomChat saved = (RoomChat) chatRepository.create(room);

        List<RoomSummary> rooms = chatRepository.listRooms(bob.getId(), "java", 0, 10);
        assertThat(rooms).hasSize(1);
        assertThat(rooms.get(0).title()).isEqualTo("Java Talks");
        assertThat(rooms.get(0).member()).isFalse();
        assertThat(chatRepository.countRooms("java")).isEqualTo(1);

        chatRepository.addMember(saved.getId(), bob.getId(), ChatRole.MEMBER);

        assertThat(chatRepository.listRooms(bob.getId(), "", 0, 10).get(0).member()).isTrue();
    }

    @Test
    void joinedRoomsAppearInUserChatsWithUnreadAndLastMessage() {
        User alice = createUser("alice");
        User bob = createUser("bob");
        User outsider = createUser("outsider");

        RoomChat room = new RoomChat(0, alice.getId(), Instant.now(), "General", "Description");
        room.addMember(alice, ChatRole.OWNER);
        RoomChat saved = (RoomChat) chatRepository.create(room);
        chatRepository.addMember(saved.getId(), bob.getId(), ChatRole.MEMBER);
        messageRepository.create(saved.getId(), alice, "hello room");

        List<ChatSummary> bobChats = chatRepository.listForUser(bob.getId());
        assertThat(bobChats).hasSize(1);
        ChatSummary summary = bobChats.get(0);
        assertThat(summary.type()).isEqualTo(ChatType.ROOM);
        assertThat(summary.title()).isEqualTo("General");
        assertThat(summary.description()).isEqualTo("Description");
        assertThat(summary.memberCount()).isEqualTo(2);
        assertThat(summary.unreadCount()).isEqualTo(1);
        assertThat(summary.lastMessage().text()).isEqualTo("hello room");
        assertThat(summary.peer()).isNull();

        assertThat(chatRepository.listForUser(outsider.getId())).isEmpty();
    }

    @Test
    void findBannedUsersJoinsUsersAndOrdersByBannedAt() {
        User alice = createUser("alice");
        User bob = createUser("bob");
        User carol = createUser("carol");
        GroupChat chat = new GroupChat(0, alice.getId(), Instant.now(), "Team", 5);
        chat.addMember(alice, ChatRole.OWNER);
        chat.addMember(bob, ChatRole.MEMBER);
        chat.addMember(carol, ChatRole.MEMBER);
        chatRepository.create(chat);

        chatRepository.ban(chat.getId(), carol.getId());
        chatRepository.ban(chat.getId(), bob.getId());
        jdbc.sql("""
                        UPDATE chat_bans
                           SET banned_at = CASE
                               WHEN user_id = :carolId THEN now() - interval '10 minutes'
                               ELSE now()
                           END
                         WHERE chat_id = :chatId
                        """)
                .param("carolId", carol.getId())
                .param("chatId", chat.getId())
                .update();

        assertThat(chatRepository.findBannedUsers(chat.getId()))
                .extracting(User::getUsername)
                .containsExactly("carol", "bob");
    }

    @Test
    void findSummaryForUserReturnsPersonalSummary() {
        User alice = createUser("alice");
        User bob = createUser("bob");
        PrivateChat chat = createPrivateChat(alice, bob);
        messageRepository.create(chat.getId(), bob, "hi");

        ChatSummary summary = chatRepository.findSummaryForUser(chat.getId(), alice.getId())
                .orElseThrow();
        assertThat(summary.peer().username()).isEqualTo("bob");
        assertThat(summary.unreadCount()).isEqualTo(1);
        assertThat(summary.ownerId()).isNull();
        assertThat(summary.lastMessage().text()).isEqualTo("hi");
    }

    @Test
    void bansAreLoadedWithChat() {
        User alice = createUser("alice");
        User bob = createUser("bob");
        GroupChat chat = new GroupChat(0, alice.getId(), Instant.now(), "Team", 5);
        chat.addMember(alice, ChatRole.OWNER);
        chat.addMember(bob, ChatRole.MEMBER);
        chatRepository.create(chat);

        chatRepository.ban(chat.getId(), bob.getId());

        assertThat(chatRepository.findById(chat.getId()).orElseThrow().isBanned(bob.getId())).isTrue();

        chatRepository.unban(chat.getId(), bob.getId());

        assertThat(chatRepository.findById(chat.getId()).orElseThrow().isBanned(bob.getId())).isFalse();
    }

    @Test
    void deletingChatCascadesMessagesAndMembers() {
        User alice = createUser("alice");
        User bob = createUser("bob");
        PrivateChat chat = createPrivateChat(alice, bob);
        Message message = messageRepository.create(chat.getId(), alice, "bye");

        chatRepository.delete(chat.getId());

        assertThat(chatRepository.findById(chat.getId())).isEmpty();
        assertThat(messageRepository.findById(message.getId())).isEmpty();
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

    private PrivateChat createPrivateChat(User first, User second) {
        PrivateChat chat = new PrivateChat(0, first.getId(), Instant.now());
        chat.addMember(first, ChatRole.OWNER);
        chat.addMember(second, ChatRole.MEMBER);
        Chat saved = chatRepository.create(chat);
        return (PrivateChat) saved;
    }
}
