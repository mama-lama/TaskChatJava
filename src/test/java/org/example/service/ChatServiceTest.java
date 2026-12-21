package org.example.service;

import org.example.AbstractIntegrationTest;
import org.example.exception.ForbiddenException;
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

import java.util.ArrayList;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@Transactional
class ChatServiceTest extends AbstractIntegrationTest {

    @Autowired
    private UserService userService;

    @Autowired
    private ChatService chatService;

    @Test
    void privateChatIsIdempotentForTheSamePair() {
        User alice = createUser("alice");
        User bob = createUser("bob");

        PrivateChat first = chatService.createPrivateChat(alice.getId(), bob.getId());
        PrivateChat second = chatService.createPrivateChat(bob.getId(), alice.getId());

        assertThat(second.getId()).isEqualTo(first.getId());
        assertThat(chatService.listForUser(alice.getId())).hasSize(1);
    }

    @Test
    void groupStartsWithOneOwnerAndRespectsMaxUsers() {
        User owner = createUser("owner");
        User member = createUser("member");
        User outsider = createUser("outsider");

        GroupChat chat = chatService.createGroupChat(owner.getId(), "Team", 2);
        chatService.addUserToChat(chat.getId(), owner.getId(), member.getId());

        assertThat(chatService.getChat(chat.getId()).getMembers()).hasSize(2);
        assertThatThrownBy(() -> chatService.addUserToChat(chat.getId(), owner.getId(), outsider.getId()))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("максимальное");
    }

    @Test
    void onlyOwnerCanRenameAndDelete() {
        User owner = createUser("owner");
        User member = createUser("member");
        GroupChat chat = chatService.createGroupChat(owner.getId(), "Team", 5);
        chatService.addUserToChat(chat.getId(), owner.getId(), member.getId());

        assertThatThrownBy(() -> chatService.renameChat(chat.getId(), member.getId(), "Hacked"))
                .isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> chatService.deleteChat(chat.getId(), member.getId()))
                .isInstanceOf(ForbiddenException.class);

        chatService.renameChat(chat.getId(), owner.getId(), "New name");
        assertThat(chatService.getChat(chat.getId()).getTitle()).isEqualTo("New name");
    }

    @Test
    void ownerCannotLeaveButMemberCan() {
        User owner = createUser("owner");
        User member = createUser("member");
        GroupChat chat = chatService.createGroupChat(owner.getId(), "Team", 5);
        chatService.addUserToChat(chat.getId(), owner.getId(), member.getId());

        assertThatThrownBy(() -> chatService.leaveChat(chat.getId(), owner.getId()))
                .isInstanceOf(ForbiddenException.class);

        chatService.leaveChat(chat.getId(), member.getId());

        assertThat(chatService.getChat(chat.getId()).containsUser(member.getId())).isFalse();
    }

    @Test
    void nonMemberCannotReadOrWrite() {
        User alice = createUser("alice");
        User bob = createUser("bob");
        User outsider = createUser("outsider");
        PrivateChat chat = chatService.createPrivateChat(alice.getId(), bob.getId());

        assertThatThrownBy(() -> chatService.sendMessage(chat.getId(), outsider.getId(), "hi"))
                .isInstanceOf(ForbiddenException.class);
        assertThatThrownBy(() -> chatService.getMessages(chat.getId(), outsider.getId(), null, null, 20))
                .isInstanceOf(ForbiddenException.class);
    }

    @Test
    void bannedMemberCannotSendMessages() {
        User owner = createUser("owner");
        User member = createUser("member");
        GroupChat chat = chatService.createGroupChat(owner.getId(), "Team", 5);
        chatService.addUserToChat(chat.getId(), owner.getId(), member.getId());

        chatService.banUser(chat.getId(), owner.getId(), member.getId());

        assertThatThrownBy(() -> chatService.sendMessage(chat.getId(), member.getId(), "hi"))
                .isInstanceOf(ForbiddenException.class)
                .hasMessageContaining("забанен");
    }

    @Test
    void messagesAreReturnedInAscendingOrderWithCursorPagination() {
        User alice = createUser("alice");
        User bob = createUser("bob");
        PrivateChat chat = chatService.createPrivateChat(alice.getId(), bob.getId());
        List<Message> created = new ArrayList<>();
        for (int i = 1; i <= 5; i++) {
            created.add(chatService.sendMessage(chat.getId(), alice.getId(), "m" + i));
        }
        long secondId = created.get(1).getId();
        long fourthId = created.get(3).getId();

        MessagePage latest = chatService.getMessages(chat.getId(), alice.getId(), null, null, 2);
        assertThat(latest.hasMore()).isTrue();
        assertThat(latest.messages()).extracting(Message::getText)
                .containsExactly("m4", "m5");

        MessagePage older = chatService.getMessages(chat.getId(), alice.getId(), fourthId, null, 2);
        assertThat(older.hasMore()).isTrue();
        assertThat(older.messages()).extracting(Message::getText)
                .containsExactly("m2", "m3");

        MessagePage oldest = chatService.getMessages(chat.getId(), alice.getId(), secondId, null, 2);
        assertThat(oldest.hasMore()).isFalse();
        assertThat(oldest.messages()).extracting(Message::getText)
                .containsExactly("m1");
    }

    @Test
    void markReadResetsUnreadCount() {
        User alice = createUser("alice");
        User bob = createUser("bob");
        PrivateChat chat = chatService.createPrivateChat(alice.getId(), bob.getId());
        Message message = chatService.sendMessage(chat.getId(), bob.getId(), "hello");

        ChatSummary before = chatService.listForUser(alice.getId()).get(0);
        assertThat(before.unreadCount()).isEqualTo(1);

        chatService.markRead(chat.getId(), alice.getId(), message.getId());

        assertThat(chatService.listForUser(alice.getId()).get(0).unreadCount()).isZero();
    }

    @Test
    void roomCanBeJoinedAndLeft() {
        User owner = createUser("owner");
        User visitor = createUser("visitor");
        RoomChat room = chatService.createRoom(owner.getId(), "Java", "About Java");

        assertThat(chatService.listRooms(visitor.getId(), "java", 0, 10).rooms())
                .extracting(RoomSummary::member)
                .containsExactly(false);

        chatService.joinRoom(room.getId(), visitor.getId());

        assertThat(chatService.listRooms(visitor.getId(), "java", 0, 10).rooms().get(0).member()).isTrue();
        assertThat(chatService.getChat(room.getId()).getType()).isEqualTo(ChatType.ROOM);

        chatService.leaveChat(room.getId(), visitor.getId());

        assertThat(chatService.listRooms(visitor.getId(), "java", 0, 10).rooms().get(0).member()).isFalse();
    }

    @Test
    void privateChatHasNoOwnerAndEitherMemberCanDeleteIt() {
        User alice = createUser("alice_priv");
        User bob = createUser("bob_priv");
        User outsider = createUser("outsider_priv");
        PrivateChat chat = chatService.createPrivateChat(alice.getId(), bob.getId());

        assertThat(chat.isOwner(alice.getId())).isFalse();
        assertThat(chat.isOwner(bob.getId())).isFalse();
        assertThat(chat.findMember(alice.getId())).get()
                .extracting(member -> member.role())
                .isEqualTo(ChatRole.MEMBER);
        assertThat(chat.findMember(bob.getId())).get()
                .extracting(member -> member.role())
                .isEqualTo(ChatRole.MEMBER);

        assertThatThrownBy(() -> chatService.deleteChat(chat.getId(), outsider.getId()))
                .isInstanceOf(ForbiddenException.class);

        chatService.deleteChat(chat.getId(), bob.getId());
        assertThatThrownBy(() -> chatService.getChat(chat.getId()))
                .isInstanceOf(org.example.exception.NotFoundException.class);
    }

    @Test
    void bannedUsersListAndTypingPermission() {
        User owner = createUser("owner_typing");
        User member = createUser("member_typing");
        GroupChat chat = chatService.createGroupChat(owner.getId(), "Typing", 5);
        chatService.addUserToChat(chat.getId(), owner.getId(), member.getId());

        chatService.banUser(chat.getId(), owner.getId(), member.getId());
        assertThat(chatService.getBannedUsers(chat.getId(), owner.getId()))
                .extracting(User::getUsername)
                .containsExactly("member_typing");
        assertThatThrownBy(() -> chatService.requireTypingAllowed(chat.getId(), member.getId()))
                .isInstanceOf(ForbiddenException.class);

        chatService.unbanUser(chat.getId(), owner.getId(), member.getId());
        assertThat(chatService.requireTypingAllowed(chat.getId(), member.getId()).getUsername())
                .isEqualTo("member_typing");
    }

    @Test
    void bannedUserCanBeUnbanned() {
        User owner = createUser("owner");
        User member = createUser("member");
        GroupChat chat = chatService.createGroupChat(owner.getId(), "Team", 5);
        chatService.addUserToChat(chat.getId(), owner.getId(), member.getId());

        chatService.banUser(chat.getId(), owner.getId(), member.getId());
        chatService.unbanUser(chat.getId(), owner.getId(), member.getId());

        Chat loaded = chatService.getChat(chat.getId());
        assertThat(loaded.isBanned(member.getId())).isFalse();
        assertThat(loaded.findMember(member.getId())).get()
                .extracting(memberData -> memberData.role())
                .isEqualTo(ChatRole.MEMBER);
    }

    private User createUser(String username) {
        return userService.createUser(username, username + "@test.local", username, "{noop}");
    }
}
