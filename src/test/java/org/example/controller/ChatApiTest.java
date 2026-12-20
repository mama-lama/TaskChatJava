package org.example.controller;

import com.jayway.jsonpath.JsonPath;
import org.example.AbstractIntegrationTest;
import org.example.model.User;
import org.example.service.UserService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.everyItem;
import static org.hamcrest.Matchers.is;
import static org.hamcrest.Matchers.nullValue;
import static org.example.support.CsrfMockMvc.csrf;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@AutoConfigureMockMvc
@Transactional
class ChatApiTest extends AbstractIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private UserService userService;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void privateChatFlowWithMessagesUnreadAndRead() throws Exception {
        createUser("alice_chat");
        User bob = createUser("bob_chat");
        createUser("outsider_chat");

        MockHttpSession aliceSession = login("alice_chat");
        MockHttpSession bobSession = login("bob_chat");
        MockHttpSession outsiderSession = login("outsider_chat");

        MvcResult created = mockMvc.perform(post("/api/chats/private")
                        .with(csrf())
                        .session(aliceSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"otherUserId":"%s"}
                                """.formatted(bob.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("PRIVATE"))
                .andExpect(jsonPath("$.peer.username").value("bob_chat"))
                .andExpect(jsonPath("$.members.length()").value(2))
                .andExpect(jsonPath("$.owner").value(false))
                .andExpect(jsonPath("$.ownerId").value(nullValue()))
                .andExpect(jsonPath("$.members[*].role", everyItem(is("MEMBER"))))
                .andReturn();

        long chatId = idFrom(created, "$.id");

        MvcResult sent = mockMvc.perform(post("/api/chats/{id}/messages", chatId)
                        .with(csrf())
                        .session(aliceSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"text":"hello bob"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.sender.username").value("alice_chat"))
                .andExpect(jsonPath("$.text").value("hello bob"))
                .andReturn();

        long messageId = idFrom(sent, "$.id");

        mockMvc.perform(get("/api/chats/{id}/messages", chatId).session(bobSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.messages.length()").value(1))
                .andExpect(jsonPath("$.messages[0].text").value("hello bob"));

        mockMvc.perform(get("/api/chats/{id}/messages", chatId).session(outsiderSession))
                .andExpect(status().isForbidden());

        mockMvc.perform(get("/api/chats").session(bobSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].unreadCount").value(1))
                .andExpect(jsonPath("$[0].lastMessage.text").value("hello bob"))
                .andExpect(jsonPath("$[0].ownerId").value(nullValue()));

        mockMvc.perform(post("/api/chats/{id}/read", chatId)
                        .with(csrf())
                        .session(bobSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"messageId": %d}
                                """.formatted(messageId)))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/chats").session(bobSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].unreadCount").value(0));
    }

    @Test
    void groupPermissionsMemberManagementAndBans() throws Exception {
        createUser("owner_chat");
        User member = createUser("member_chat");
        User outsider = createUser("outsider_group");

        MockHttpSession ownerSession = login("owner_chat");
        MockHttpSession memberSession = login("member_chat");

        MvcResult created = mockMvc.perform(post("/api/chats/group")
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Team","maxUsers":5}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("GROUP"))
                .andExpect(jsonPath("$.title").value("Team"))
                .andReturn();

        long chatId = idFrom(created, "$.id");

        mockMvc.perform(post("/api/chats/{id}/members", chatId)
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"userId":"%s"}
                                """.formatted(member.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.members.length()").value(2));

        mockMvc.perform(get("/api/chats/{id}/members", chatId).session(memberSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2));

        mockMvc.perform(get("/api/chats/{id}", chatId).session(memberSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Team"));

        mockMvc.perform(post("/api/chats/{id}/members", chatId)
                        .with(csrf())
                        .session(memberSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"userId":"%s"}
                                """.formatted(outsider.getId())))
                .andExpect(status().isForbidden());

        mockMvc.perform(post("/api/chats/{id}/bans", chatId)
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"userId":"%s"}
                                """.formatted(member.getId())))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/chats/{id}/messages", chatId)
                        .with(csrf())
                        .session(memberSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"text":"banned message"}
                                """))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/chats/{id}/bans/{userId}", chatId, member.getId())
                        .with(csrf())
                        .session(ownerSession))
                .andExpect(status().isNoContent());

        mockMvc.perform(post("/api/chats/{id}/messages", chatId)
                        .with(csrf())
                        .session(memberSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"text":"member message"}
                                """))
                .andExpect(status().isCreated());

        mockMvc.perform(patch("/api/chats/{id}", chatId)
                        .with(csrf())
                        .session(memberSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Hacked"}
                                """))
                .andExpect(status().isForbidden());

        mockMvc.perform(patch("/api/chats/{id}", chatId)
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Renamed"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.title").value("Renamed"));

        mockMvc.perform(delete("/api/chats/{id}/members/{userId}", chatId, member.getId())
                        .with(csrf())
                        .session(ownerSession))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/chats/{id}/messages", chatId).session(memberSession))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/chats/{id}", chatId)
                        .with(csrf())
                        .session(ownerSession))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/chats/{id}", chatId).session(ownerSession))
                .andExpect(status().isNotFound());
    }

    @Test
    void privateChatCanBeDeletedByEitherParticipant() throws Exception {
        createUser("private_creator");
        createUser("private_other");
        createUser("private_outsider");

        MockHttpSession creatorSession = login("private_creator");
        MockHttpSession otherSession = login("private_other");
        MockHttpSession outsiderSession = login("private_outsider");
        User other = userService.search("private_other", 10).get(0);

        MvcResult created = mockMvc.perform(post("/api/chats/private")
                        .with(csrf())
                        .session(creatorSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"otherUserId":"%s"}
                                """.formatted(other.getId())))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.owner").value(false))
                .andExpect(jsonPath("$.ownerId").value(nullValue()))
                .andExpect(jsonPath("$.members[*].role", everyItem(is("MEMBER"))))
                .andReturn();
        long chatId = idFrom(created, "$.id");

        mockMvc.perform(delete("/api/chats/{id}", chatId)
                        .with(csrf())
                        .session(outsiderSession))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/chats/{id}", chatId)
                        .with(csrf())
                        .session(otherSession))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/chats/{id}", chatId).session(creatorSession))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/chats/{id}", chatId).session(otherSession))
                .andExpect(status().isNotFound());
    }

    @Test
    void groupMemberCannotDeleteGroup() throws Exception {
        createUser("group_owner_del");
        User member = createUser("group_member_del");
        MockHttpSession ownerSession = login("group_owner_del");
        MockHttpSession memberSession = login("group_member_del");

        MvcResult created = mockMvc.perform(post("/api/chats/group")
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Protected","maxUsers":5}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        long chatId = idFrom(created, "$.id");

        mockMvc.perform(post("/api/chats/{id}/members", chatId)
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"userId":"%s"}
                                """.formatted(member.getId())))
                .andExpect(status().isOk());

        mockMvc.perform(delete("/api/chats/{id}", chatId)
                        .with(csrf())
                        .session(memberSession))
                .andExpect(status().isForbidden());

        mockMvc.perform(delete("/api/chats/{id}", chatId)
                        .with(csrf())
                        .session(ownerSession))
                .andExpect(status().isNoContent());
    }

    @Test
    void bansListIsOwnerOnlyAndMembersExposeBannedFlag() throws Exception {
        createUser("bans_owner");
        createUser("bans_member");
        createUser("bans_outsider");
        MockHttpSession ownerSession = login("bans_owner");
        MockHttpSession memberSession = login("bans_member");
        MockHttpSession outsiderSession = login("bans_outsider");
        User member = userService.search("bans_member", 10).get(0);

        MvcResult created = mockMvc.perform(post("/api/chats/group")
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Ban Team","maxUsers":5}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        long chatId = idFrom(created, "$.id");

        mockMvc.perform(post("/api/chats/{id}/members", chatId)
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"userId":"%s"}
                                """.formatted(member.getId())))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/chats/{id}/bans", chatId)
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"userId":"%s"}
                                """.formatted(member.getId())))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/chats/{id}/bans", chatId).session(ownerSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(member.getId().toString()))
                .andExpect(jsonPath("$[0].username").value("bans_member"))
                .andExpect(jsonPath("$[0].displayName").value("bans_member"))
                .andExpect(jsonPath("$[0].email").doesNotExist());

        mockMvc.perform(get("/api/chats/{id}/bans", chatId).session(memberSession))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/chats/{id}/bans", chatId).session(outsiderSession))
                .andExpect(status().isForbidden());

        MvcResult membersResult = mockMvc.perform(get("/api/chats/{id}/members", chatId)
                        .session(ownerSession))
                .andExpect(status().isOk())
                .andReturn();
        List<Boolean> bannedFlags = JsonPath.read(
                membersResult.getResponse().getContentAsString(),
                "$[?(@.username == 'bans_member')].banned"
        );
        assertThat(bannedFlags).containsExactly(true);

        mockMvc.perform(delete("/api/chats/{id}/bans/{userId}", chatId, member.getId())
                        .with(csrf())
                        .session(ownerSession))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/chats/{id}/bans", chatId).session(ownerSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void bansEndpointRejectsPrivateChatAndMissingChat() throws Exception {
        createUser("bans_private_a");
        createUser("bans_private_b");
        MockHttpSession session = login("bans_private_a");
        User other = userService.search("bans_private_b", 10).get(0);

        MvcResult created = mockMvc.perform(post("/api/chats/private")
                        .with(csrf())
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"otherUserId":"%s"}
                                """.formatted(other.getId())))
                .andExpect(status().isOk())
                .andReturn();
        long chatId = idFrom(created, "$.id");

        mockMvc.perform(get("/api/chats/{id}/bans", chatId).session(session))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Баны только для групп и комнат"));

        mockMvc.perform(get("/api/chats/{id}/bans", 999999999L).session(session))
                .andExpect(status().isNotFound());
    }

    @Test
    void roomCanBeFoundJoinedAndLeft() throws Exception {
        createUser("room_owner");
        createUser("room_visitor");

        MockHttpSession ownerSession = login("room_owner");
        MockHttpSession visitorSession = login("room_visitor");

        MvcResult created = mockMvc.perform(post("/api/rooms")
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"Java Room","description":"About Java"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("ROOM"))
                .andReturn();

        long roomId = idFrom(created, "$.id");

        mockMvc.perform(patch("/api/chats/{id}", roomId)
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"description":"Updated description"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.description").value("Updated description"));

        mockMvc.perform(get("/api/rooms")
                        .param("search", "Java")
                        .session(visitorSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.rooms.length()").value(1))
                .andExpect(jsonPath("$.rooms[0].title").value("Java Room"))
                .andExpect(jsonPath("$.rooms[0].member").value(false));

        mockMvc.perform(post("/api/rooms/{id}/join", roomId)
                        .with(csrf())
                        .session(visitorSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.members.length()").value(2));

        mockMvc.perform(get("/api/chats/{id}", roomId).session(visitorSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.type").value("ROOM"))
                .andExpect(jsonPath("$.title").value("Java Room"));

        mockMvc.perform(post("/api/chats/{id}/leave", roomId)
                        .with(csrf())
                        .session(visitorSession))
                .andExpect(status().isNoContent());

        mockMvc.perform(get("/api/chats/{id}", roomId).session(visitorSession))
                .andExpect(status().isForbidden());
    }

    @Test
    void joinedRoomsAppearInChatsListWithUnreadAndLastMessage() throws Exception {
        createUser("room_list_owner");
        createUser("room_list_visitor");
        MockHttpSession ownerSession = login("room_list_owner");
        MockHttpSession visitorSession = login("room_list_visitor");

        MvcResult created = mockMvc.perform(post("/api/rooms")
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"title":"General Room","description":"Room description"}
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        long roomId = idFrom(created, "$.id");

        mockMvc.perform(get("/api/chats").session(visitorSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(0));

        mockMvc.perform(get("/api/chats").session(ownerSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].type").value("ROOM"))
                .andExpect(jsonPath("$[0].title").value("General Room"))
                .andExpect(jsonPath("$[0].description").value("Room description"))
                .andExpect(jsonPath("$[0].memberCount").value(1))
                .andExpect(jsonPath("$[0].peer").value(nullValue()));

        mockMvc.perform(post("/api/rooms/{id}/join", roomId)
                        .with(csrf())
                        .session(visitorSession))
                .andExpect(status().isOk());

        mockMvc.perform(post("/api/chats/{id}/messages", roomId)
                        .with(csrf())
                        .session(ownerSession)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"text":"room hello"}
                                """))
                .andExpect(status().isCreated());

        mockMvc.perform(get("/api/chats").session(visitorSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].id").value(roomId))
                .andExpect(jsonPath("$[0].type").value("ROOM"))
                .andExpect(jsonPath("$[0].title").value("General Room"))
                .andExpect(jsonPath("$[0].memberCount").value(2))
                .andExpect(jsonPath("$[0].unreadCount").value(1))
                .andExpect(jsonPath("$[0].lastMessage.text").value("room hello"))
                .andExpect(jsonPath("$[0].peer").value(nullValue()));
    }

    @Test
    void userSearchAndProfileDoNotExposeEmail() throws Exception {
        createUser("alice_search");
        User bob = createUser("bob_search");
        MockHttpSession aliceSession = login("alice_search");

        mockMvc.perform(get("/api/users")
                        .param("q", "alice")
                        .session(aliceSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].username").value("alice_search"))
                .andExpect(jsonPath("$[0].email").doesNotExist());

        mockMvc.perform(get("/api/users/{id}", bob.getId()).session(aliceSession))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("bob_search"))
                .andExpect(jsonPath("$.email").doesNotExist());
    }

    @Test
    void userCanUpdateOwnDisplayName() throws Exception {
        User user = createUser("profile_user");
        MockHttpSession session = login("profile_user");

        mockMvc.perform(patch("/api/users/me")
                        .with(csrf())
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"displayName":"New Name"}
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("profile_user"))
                .andExpect(jsonPath("$.displayName").value("New Name"));

        mockMvc.perform(get("/api/auth/me").session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("New Name"));

        mockMvc.perform(get("/api/users/{id}", user.getId()).session(session))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.displayName").value("New Name"));
    }

    @Test
    void updateProfileRejectsBlankDisplayName() throws Exception {
        createUser("profile_blank");
        MockHttpSession session = login("profile_blank");

        mockMvc.perform(patch("/api/users/me")
                        .with(csrf())
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"displayName":"   "}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors").isArray());
    }

    @Test
    void chatEndpointsRequireAuthentication() throws Exception {
        mockMvc.perform(get("/api/chats"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(get("/api/rooms"))
                .andExpect(status().isUnauthorized());

        mockMvc.perform(patch("/api/users/me")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"displayName":"No Auth"}
                                """))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401));
    }

    private User createUser(String username) {
        return userService.createUser(
                username,
                username + "@test.local",
                username,
                passwordEncoder.encode("password123")
        );
    }

    private MockHttpSession login(String username) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/login")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"username":"%s","password":"password123"}
                                """.formatted(username)))
                .andExpect(status().isOk())
                .andReturn();

        MockHttpSession session = (MockHttpSession) result.getRequest().getSession(false);
        assertThat(session).isNotNull();
        return session;
    }

    private long idFrom(MvcResult result, String path) throws Exception {
        Number id = JsonPath.read(result.getResponse().getContentAsString(), path);
        return id.longValue();
    }
}
