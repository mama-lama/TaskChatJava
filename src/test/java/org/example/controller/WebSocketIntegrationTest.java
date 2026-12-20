package org.example.controller;

import com.jayway.jsonpath.JsonPath;
import org.example.AbstractIntegrationTest;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpHeaders;
import org.springframework.messaging.converter.JacksonJsonMessageConverter;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;

import java.lang.reflect.Type;
import java.net.CookieManager;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class WebSocketIntegrationTest extends AbstractIntegrationTest {

    @LocalServerPort
    private int port;

    @Test
    void messageSentViaRestIsDeliveredToChatSubscriber() throws Exception {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String aliceName = "ws_a_" + suffix;
        String bobName = "ws_b_" + suffix;

        ApiClient alice = new ApiClient();
        ApiClient bob = new ApiClient();
        registerAndLogin(alice, aliceName);
        registerAndLogin(bob, bobName);

        HttpResponse<String> createChat = alice.post("/api/chats/private", """
                {"otherUserId":"%s"}
                """.formatted(bob.userId));
        assertThat(createChat.statusCode()).isEqualTo(200);
        long chatId = JsonPath.<Number>read(createChat.body(), "$.id").longValue();

        WebSocketStompClient stompClient = new WebSocketStompClient(new StandardWebSocketClient());
        stompClient.setMessageConverter(new JacksonJsonMessageConverter());
        StompSession stompSession = null;

        try {
            stompSession = connect(stompClient, bob, new CompletableFuture<>());

            BlockingQueue<Map<String, Object>> received = new LinkedBlockingQueue<>();
            stompSession.subscribe("/topic/chats/" + chatId, queueHandler(received));

            Thread.sleep(500);

            HttpResponse<String> send = alice.post("/api/chats/" + chatId + "/messages", """
                    {"text":"hello via websocket"}
                    """);
            assertThat(send.statusCode()).isEqualTo(201);

            Map<String, Object> payload = received.poll(5, TimeUnit.SECONDS);
            assertThat(payload).isNotNull();
            assertThat(payload.get("text")).isEqualTo("hello via websocket");
            assertThat(((Number) payload.get("chatId")).longValue()).isEqualTo(chatId);
            @SuppressWarnings("unchecked")
            Map<String, Object> sender = (Map<String, Object>) payload.get("sender");
            assertThat(sender.get("username")).isEqualTo(aliceName);
        } finally {
            if (stompSession != null && stompSession.isConnected()) {
                stompSession.disconnect();
            }
            stompClient.stop();
        }
    }

    @Test
    void spaRouteIsServedOverHttp() throws Exception {
        ApiClient client = new ApiClient();
        HttpResponse<String> response = client.get("/login");
        assertThat(response.statusCode()).isEqualTo(200);
        assertThat(response.headers().firstValue("content-type").orElse(""))
                .contains("text/html");
        assertThat(response.body()).contains("id=\"root\"");
        assertThat(response.headers().firstValue("cache-control").orElse(""))
                .contains("no-cache");
    }

    @Test
    void csrfCookieIsIssuedOverHttpWithExpectedAttributes() throws Exception {
        ApiClient client = new ApiClient();
        HttpResponse<String> response = client.get("/api/auth/me");
        assertThat(response.statusCode()).isEqualTo(401);
        assertThat(response.headers().firstValue("content-type").orElse(""))
                .contains("application/problem+json");

        String setCookie = response.headers().allValues("set-cookie").stream()
                .filter(value -> value.startsWith("XSRF-TOKEN="))
                .findFirst()
                .orElseThrow(() -> new AssertionError("Expected XSRF-TOKEN Set-Cookie header"));
        assertThat(setCookie).contains("Path=/");
        assertThat(setCookie).contains("SameSite=Lax");
        assertThat(setCookie).doesNotContain("HttpOnly");
    }

    @Test
    void secondUserReceivesChatUpdatedAndMessageCreatedOnUserTopic() throws Exception {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        String aliceName = "ws_ev_a_" + suffix;
        String bobName = "ws_ev_b_" + suffix;

        ApiClient alice = new ApiClient();
        ApiClient bob = new ApiClient();
        registerAndLogin(alice, aliceName);
        registerAndLogin(bob, bobName);

        WebSocketStompClient stompClient = new WebSocketStompClient(new StandardWebSocketClient());
        stompClient.setMessageConverter(new JacksonJsonMessageConverter());
        StompSession stompSession = null;

        try {
            stompSession = connect(stompClient, bob, new CompletableFuture<>());
            BlockingQueue<Map<String, Object>> received = new LinkedBlockingQueue<>();
            stompSession.subscribe("/topic/users/" + bob.userId, queueHandler(received));
            Thread.sleep(500);

            HttpResponse<String> createChat = alice.post("/api/chats/private", """
                    {"otherUserId":"%s"}
                    """.formatted(bob.userId));
            assertThat(createChat.statusCode()).isEqualTo(200);
            long chatId = JsonPath.<Number>read(createChat.body(), "$.id").longValue();

            Map<String, Object> chatUpdated = received.poll(5, TimeUnit.SECONDS);
            assertThat(chatUpdated).isNotNull();
            assertThat(chatUpdated.get("type")).isEqualTo("CHAT_UPDATED");
            @SuppressWarnings("unchecked")
            Map<String, Object> summary = (Map<String, Object>) chatUpdated.get("payload");
            assertThat(((Number) summary.get("id")).longValue()).isEqualTo(chatId);
            assertThat(summary.get("type")).isEqualTo("PRIVATE");

            HttpResponse<String> send = alice.post("/api/chats/" + chatId + "/messages", """
                    {"text":"event message"}
                    """);
            assertThat(send.statusCode()).isEqualTo(201);

            Map<String, Object> messageCreated = received.poll(5, TimeUnit.SECONDS);
            assertThat(messageCreated).isNotNull();
            assertThat(messageCreated.get("type")).isEqualTo("MESSAGE_CREATED");
            @SuppressWarnings("unchecked")
            Map<String, Object> message = (Map<String, Object>) messageCreated.get("payload");
            assertThat(message.get("text")).isEqualTo("event message");
            assertThat(((Number) message.get("chatId")).longValue()).isEqualTo(chatId);

            HttpResponse<String> updateProfile = alice.patch("/api/users/me", """
                    {"displayName":"Alice Updated"}
                    """);
            assertThat(updateProfile.statusCode()).isEqualTo(200);

            Map<String, Object> userUpdated = received.poll(5, TimeUnit.SECONDS);
            assertThat(userUpdated).isNotNull();
            assertThat(userUpdated.get("type")).isEqualTo("USER_UPDATED");
            @SuppressWarnings("unchecked")
            Map<String, Object> updatedUser = (Map<String, Object>) userUpdated.get("payload");
            assertThat(updatedUser.get("id")).isEqualTo(alice.userId);
            assertThat(updatedUser.get("username")).isEqualTo(aliceName);
            assertThat(updatedUser.get("displayName")).isEqualTo("Alice Updated");

            HttpResponse<String> deleteChat = alice.delete("/api/chats/" + chatId);
            assertThat(deleteChat.statusCode()).isEqualTo(204);

            Map<String, Object> chatDeleted = received.poll(5, TimeUnit.SECONDS);
            assertThat(chatDeleted).isNotNull();
            assertThat(chatDeleted.get("type")).isEqualTo("CHAT_DELETED");
            @SuppressWarnings("unchecked")
            Map<String, Object> deletedPayload = (Map<String, Object>) chatDeleted.get("payload");
            assertThat(((Number) deletedPayload.get("chatId")).longValue()).isEqualTo(chatId);
            assertThat(deletedPayload.get("reason")).isEqualTo("DELETED");
        } finally {
            if (stompSession != null && stompSession.isConnected()) {
                stompSession.disconnect();
            }
            stompClient.stop();
        }
    }

    @Test
    void subscriptionToForeignUserTopicProducesError() throws Exception {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        ApiClient alice = new ApiClient();
        ApiClient bob = new ApiClient();
        registerAndLogin(alice, "ws_f_a_" + suffix);
        registerAndLogin(bob, "ws_f_b_" + suffix);

        WebSocketStompClient stompClient = new WebSocketStompClient(new StandardWebSocketClient());
        stompClient.setMessageConverter(new JacksonJsonMessageConverter());
        CompletableFuture<Throwable> errorFuture = new CompletableFuture<>();
        StompSession stompSession = null;

        try {
            stompSession = connect(stompClient, alice, errorFuture);
            stompSession.subscribe("/topic/users/" + bob.userId,
                    queueHandler(new LinkedBlockingQueue<>()));

            Throwable error = errorFuture.get(5, TimeUnit.SECONDS);
            assertThat(error).isNotNull();
        } finally {
            if (stompSession != null && stompSession.isConnected()) {
                stompSession.disconnect();
            }
            stompClient.stop();
        }
    }

    @Test
    void typingIsDeliveredToMemberAndRejectedForOutsiderAndBannedUser() throws Exception {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        ApiClient alice = new ApiClient();
        ApiClient bob = new ApiClient();
        ApiClient outsider = new ApiClient();
        registerAndLogin(alice, "ws_t_a_" + suffix);
        registerAndLogin(bob, "ws_t_b_" + suffix);
        registerAndLogin(outsider, "ws_t_o_" + suffix);

        HttpResponse<String> createGroup = alice.post("/api/chats/group", """
                {"title":"Typing group","maxUsers":5}
                """);
        assertThat(createGroup.statusCode()).isEqualTo(201);
        long chatId = JsonPath.<Number>read(createGroup.body(), "$.id").longValue();

        HttpResponse<String> addBob = alice.post("/api/chats/" + chatId + "/members", """
                {"userId":"%s"}
                """.formatted(bob.userId));
        assertThat(addBob.statusCode()).isEqualTo(200);

        WebSocketStompClient bobClient = new WebSocketStompClient(new StandardWebSocketClient());
        bobClient.setMessageConverter(new JacksonJsonMessageConverter());
        WebSocketStompClient outsiderClient = new WebSocketStompClient(new StandardWebSocketClient());
        outsiderClient.setMessageConverter(new JacksonJsonMessageConverter());

        CompletableFuture<Throwable> bobError = new CompletableFuture<>();
        CompletableFuture<Throwable> outsiderError = new CompletableFuture<>();
        StompSession bobSession = null;
        StompSession outsiderSession = null;

        try {
            bobSession = connect(bobClient, bob, bobError);
            outsiderSession = connect(outsiderClient, outsider, outsiderError);

            BlockingQueue<Map<String, Object>> typingEvents = new LinkedBlockingQueue<>();
            bobSession.subscribe("/topic/chats/" + chatId + "/typing", queueHandler(typingEvents));
            Thread.sleep(500);

            bobSession.send("/app/chats/" + chatId + "/typing", Map.of("typing", true));

            Map<String, Object> typing = typingEvents.poll(5, TimeUnit.SECONDS);
            assertThat(typing).isNotNull();
            assertThat(typing.get("userId")).isEqualTo(bob.userId.toString());
            assertThat(typing.get("displayName")).isEqualTo("ws_t_b_" + suffix);
            assertThat(typing.get("typing")).isEqualTo(true);

            outsiderSession.send("/app/chats/" + chatId + "/typing", Map.of("typing", true));
            assertThat(outsiderError.get(5, TimeUnit.SECONDS)).isNotNull();

            HttpResponse<String> ban = alice.post("/api/chats/" + chatId + "/bans", """
                    {"userId":"%s"}
                    """.formatted(bob.userId));
            assertThat(ban.statusCode()).isEqualTo(204);

            bobSession.send("/app/chats/" + chatId + "/typing", Map.of("typing", true));
            assertThat(bobError.get(5, TimeUnit.SECONDS)).isNotNull();
        } finally {
            if (bobSession != null && bobSession.isConnected()) {
                bobSession.disconnect();
            }
            if (outsiderSession != null && outsiderSession.isConnected()) {
                outsiderSession.disconnect();
            }
            bobClient.stop();
            outsiderClient.stop();
        }
    }

    @Test
    void presenceEndpointReturnsOnlineParticipants() throws Exception {
        String suffix = UUID.randomUUID().toString().replace("-", "").substring(0, 8);
        ApiClient alice = new ApiClient();
        ApiClient bob = new ApiClient();
        registerAndLogin(alice, "ws_p_a_" + suffix);
        registerAndLogin(bob, "ws_p_b_" + suffix);

        HttpResponse<String> createChat = alice.post("/api/chats/private", """
                {"otherUserId":"%s"}
                """.formatted(bob.userId));
        long chatId = JsonPath.<Number>read(createChat.body(), "$.id").longValue();

        WebSocketStompClient aliceClient = new WebSocketStompClient(new StandardWebSocketClient());
        aliceClient.setMessageConverter(new JacksonJsonMessageConverter());
        WebSocketStompClient bobClient = new WebSocketStompClient(new StandardWebSocketClient());
        bobClient.setMessageConverter(new JacksonJsonMessageConverter());
        StompSession aliceSession = null;
        StompSession bobSession = null;
        try {
            aliceSession = connect(aliceClient, alice, new CompletableFuture<>());
            BlockingQueue<Map<String, Object>> presenceEvents = new LinkedBlockingQueue<>();
            aliceSession.subscribe("/topic/chats/" + chatId + "/presence", queueHandler(presenceEvents));
            Thread.sleep(300);

            bobSession = connect(bobClient, bob, new CompletableFuture<>());
            Map<String, Object> onlineEvent = presenceEvents.poll(5, TimeUnit.SECONDS);
            assertThat(onlineEvent).isNotNull();
            assertThat(onlineEvent.get("userId")).isEqualTo(bob.userId.toString());
            assertThat(onlineEvent.get("online")).isEqualTo(true);

            HttpResponse<String> presence = alice.get("/api/chats/" + chatId + "/presence");
            assertThat(presence.statusCode()).isEqualTo(200);
            List<String> online = JsonPath.read(presence.body(), "$");
            assertThat(online).contains(bob.userId.toString());

            bobSession.disconnect();
            bobSession = null;

            Map<String, Object> offlineEvent = presenceEvents.poll(5, TimeUnit.SECONDS);
            assertThat(offlineEvent).isNotNull();
            assertThat(offlineEvent.get("userId")).isEqualTo(bob.userId.toString());
            assertThat(offlineEvent.get("online")).isEqualTo(false);
        } finally {
            if (bobSession != null && bobSession.isConnected()) {
                bobSession.disconnect();
            }
            if (aliceSession != null && aliceSession.isConnected()) {
                aliceSession.disconnect();
            }
            bobClient.stop();
            aliceClient.stop();
        }
    }

    private String registerAndLogin(ApiClient client, String username) throws Exception {
        HttpResponse<String> register = client.post("/api/auth/register", """
                {
                  "username":"%s",
                  "email":"%s@test.local",
                  "displayName":"%s",
                  "password":"password123"
                }
                """.formatted(username, username, username));
        assertThat(register.statusCode()).isEqualTo(201);
        String id = JsonPath.read(register.body(), "$.id");
        client.userId = id;

        HttpResponse<String> login = client.post("/api/auth/login", """
                {"username":"%s","password":"password123"}
                """.formatted(username));
        assertThat(login.statusCode()).isEqualTo(200);
        assertThat(client.sessionCookie).isNotNull();
        return id;
    }

    private StompSession connect(WebSocketStompClient stompClient,
                                 ApiClient client,
                                 CompletableFuture<Throwable> errorFuture) throws Exception {
        WebSocketHttpHeaders handshakeHeaders = new WebSocketHttpHeaders();
        handshakeHeaders.add(HttpHeaders.COOKIE, client.sessionCookie);

        CompletableFuture<StompSession> connectFuture = stompClient.connectAsync(
                URI.create("ws://localhost:" + port + "/ws-native"),
                handshakeHeaders,
                new StompHeaders(),
                new StompSessionHandlerAdapter() {
                    @Override
                    public void handleException(StompSession session,
                                                StompCommand command,
                                                StompHeaders headers,
                                                byte[] payload,
                                                Throwable exception) {
                        errorFuture.complete(exception);
                    }

                    @Override
                    public void handleTransportError(StompSession session, Throwable exception) {
                        errorFuture.complete(exception);
                    }
                }
        );
        return connectFuture.get(5, TimeUnit.SECONDS);
    }

    private StompFrameHandler queueHandler(BlockingQueue<Map<String, Object>> queue) {
        return new StompFrameHandler() {
            @Override
            public Type getPayloadType(StompHeaders headers) {
                return Map.class;
            }

            @Override
            @SuppressWarnings("unchecked")
            public void handleFrame(StompHeaders headers, Object payload) {
                queue.add((Map<String, Object>) payload);
            }
        };
    }

    private final class ApiClient {
        private final HttpClient http = HttpClient.newBuilder()
                .cookieHandler(new CookieManager())
                .build();
        private final String baseUrl = "http://localhost:" + port;
        private String sessionCookie;
        private String csrfToken;
        private String userId;

        HttpResponse<String> get(String path) throws Exception {
            HttpRequest request = HttpRequest.newBuilder(URI.create(baseUrl + path))
                    .GET()
                    .build();
            HttpResponse<String> response = http.send(request, HttpResponse.BodyHandlers.ofString());
            captureCookies(response);
            return response;
        }

        HttpResponse<String> post(String path, String json) throws Exception {
            return send("POST", path, json);
        }

        HttpResponse<String> patch(String path, String json) throws Exception {
            return send("PATCH", path, json);
        }

        HttpResponse<String> delete(String path) throws Exception {
            return send("DELETE", path, null);
        }

        private HttpResponse<String> send(String method, String path, String json) throws Exception {
            ensureCsrf();
            HttpRequest.Builder builder = HttpRequest.newBuilder(URI.create(baseUrl + path));
            if (json != null) {
                builder.header(HttpHeaders.CONTENT_TYPE, "application/json");
                builder.method(method, HttpRequest.BodyPublishers.ofString(json));
            } else {
                builder.method(method, HttpRequest.BodyPublishers.noBody());
            }
            if (csrfToken != null) {
                builder.header("X-XSRF-TOKEN", csrfToken);
            }
            HttpResponse<String> response = http.send(builder.build(), HttpResponse.BodyHandlers.ofString());
            captureCookies(response);
            return response;
        }

        private void ensureCsrf() throws Exception {
            if (csrfToken == null) {
                get("/api/health");
            }
        }

        private void captureCookies(HttpResponse<String> response) {
            for (String setCookie : response.headers().allValues("set-cookie")) {
                int semicolon = setCookie.indexOf(';');
                String pair = semicolon >= 0 ? setCookie.substring(0, semicolon) : setCookie;
                int equals = pair.indexOf('=');
                if (equals <= 0) {
                    continue;
                }
                String name = pair.substring(0, equals);
                String value = pair.substring(equals + 1);
                if ("XSRF-TOKEN".equals(name)) {
                    csrfToken = value;
                } else if ("JSESSIONID".equals(name)) {
                    sessionCookie = pair;
                }
            }
        }
    }
}
