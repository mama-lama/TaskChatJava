package org.example.security;

import org.example.service.ChatService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;

import java.security.Principal;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class StompAuthInterceptorTest {

    private ChatService chatService;
    private StompAuthInterceptor interceptor;
    private ChatUserPrincipal principal;
    private Authentication authentication;
    private MessageChannel channel;

    @BeforeEach
    void setUp() {
        chatService = mock(ChatService.class);
        interceptor = new StompAuthInterceptor(chatService);
        principal = new ChatUserPrincipal(
                UUID.randomUUID(),
                "alice",
                "alice@test.local",
                "Alice",
                "hash"
        );
        authentication = new UsernamePasswordAuthenticationToken(
                principal, null, principal.getAuthorities());
        channel = mock(MessageChannel.class);
    }

    @Test
    void connectWithAuthenticatedUserIsAllowed() {
        Message<byte[]> message = message(StompCommand.CONNECT, null, authentication);

        assertThat(interceptor.preSend(message, channel)).isSameAs(message);
    }

    @Test
    void connectWithoutUserIsDenied() {
        Message<byte[]> message = message(StompCommand.CONNECT, null, null);

        assertThatThrownBy(() -> interceptor.preSend(message, channel))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void subscribeToMemberChatIsAllowed() {
        when(chatService.isMember(42L, principal.getId())).thenReturn(true);
        Message<byte[]> message = message(StompCommand.SUBSCRIBE, "/topic/chats/42", authentication);

        assertThat(interceptor.preSend(message, channel)).isSameAs(message);
    }

    @Test
    void subscribeToForeignChatIsDenied() {
        when(chatService.isMember(42L, principal.getId())).thenReturn(false);
        Message<byte[]> message = message(StompCommand.SUBSCRIBE, "/topic/chats/42", authentication);

        assertThatThrownBy(() -> interceptor.preSend(message, channel))
                .isInstanceOf(AccessDeniedException.class)
                .hasMessageContaining("не участник");
    }

    @Test
    void subscribeToUnknownTopicIsDenied() {
        Message<byte[]> message = message(StompCommand.SUBSCRIBE, "/topic/other", authentication);

        assertThatThrownBy(() -> interceptor.preSend(message, channel))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void subscribeWithoutAuthenticationIsDenied() {
        Message<byte[]> message = message(StompCommand.SUBSCRIBE, "/topic/chats/42", null);

        assertThatThrownBy(() -> interceptor.preSend(message, channel))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void sendDirectlyToTopicIsDenied() {
        Message<byte[]> message = message(StompCommand.SEND, "/topic/chats/42", authentication);

        assertThatThrownBy(() -> interceptor.preSend(message, channel))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void sendWithoutAuthenticationIsDenied() {
        Message<byte[]> message = message(StompCommand.SEND, "/app/chats/42/typing", null);

        assertThatThrownBy(() -> interceptor.preSend(message, channel))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void sendToApplicationDestinationIsAllowed() {
        Message<byte[]> message = message(StompCommand.SEND, "/app/typing", authentication);

        assertThat(interceptor.preSend(message, channel)).isSameAs(message);
    }

    @Test
    void subscribeToOwnUserTopicIsAllowed() {
        Message<byte[]> message = message(
                StompCommand.SUBSCRIBE,
                "/topic/users/" + principal.getId(),
                authentication
        );

        assertThat(interceptor.preSend(message, channel)).isSameAs(message);
    }

    @Test
    void subscribeToForeignUserTopicIsDenied() {
        Message<byte[]> message = message(
                StompCommand.SUBSCRIBE,
                "/topic/users/" + UUID.randomUUID(),
                authentication
        );

        assertThatThrownBy(() -> interceptor.preSend(message, channel))
                .isInstanceOf(AccessDeniedException.class);
    }

    @Test
    void subscribeToChatPresenceAndTypingIsAllowedForMember() {
        when(chatService.isMember(42L, principal.getId())).thenReturn(true);

        assertThat(interceptor.preSend(
                message(StompCommand.SUBSCRIBE, "/topic/chats/42/presence", authentication),
                channel
        )).isNotNull();
        assertThat(interceptor.preSend(
                message(StompCommand.SUBSCRIBE, "/topic/chats/42/typing", authentication),
                channel
        )).isNotNull();
    }

    private Message<byte[]> message(StompCommand command, String destination, Principal user) {
        StompHeaderAccessor accessor = StompHeaderAccessor.create(command);
        accessor.setSessionId("session-1");
        if (destination != null) {
            accessor.setDestination(destination);
        }
        if (user != null) {
            accessor.setUser(user);
        }
        return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
    }
}
