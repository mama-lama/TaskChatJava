package org.example.controller;

import jakarta.validation.Valid;
import org.example.dto.chat.AddMemberRequest;
import org.example.dto.chat.BanUserRequest;
import org.example.dto.chat.ChatDetailsResponse;
import org.example.dto.chat.ChatMemberResponse;
import org.example.dto.chat.CreateGroupChatRequest;
import org.example.dto.chat.CreatePrivateChatRequest;
import org.example.dto.chat.UpdateChatRequest;
import org.example.dto.user.UserResponse;
import org.example.messaging.PresenceService;
import org.example.model.Chat;
import org.example.model.GroupChat;
import org.example.model.PrivateChat;
import org.example.repository.view.ChatSummary;
import org.example.security.ChatUserPrincipal;
import org.example.service.ChatService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/chats")
public class ChatController {

    private final ChatService chatService;
    private final PresenceService presenceService;

    public ChatController(ChatService chatService, PresenceService presenceService) {
        this.chatService = chatService;
        this.presenceService = presenceService;
    }

    @GetMapping
    public List<ChatSummary> list(@AuthenticationPrincipal ChatUserPrincipal principal) {
        return chatService.listForUser(principal.getId());
    }

    @PostMapping("/private")
    public ChatDetailsResponse createPrivate(@AuthenticationPrincipal ChatUserPrincipal principal,
                                             @Valid @RequestBody CreatePrivateChatRequest request) {
        PrivateChat chat = chatService.createPrivateChat(principal.getId(), request.otherUserId());
        return ChatDetailsResponse.from(chat, principal.getId());
    }

    @PostMapping("/group")
    public ResponseEntity<ChatDetailsResponse> createGroup(@AuthenticationPrincipal ChatUserPrincipal principal,
                                                           @Valid @RequestBody CreateGroupChatRequest request) {
        GroupChat chat = chatService.createGroupChat(
                principal.getId(),
                request.title(),
                request.maxUsers()
        );
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ChatDetailsResponse.from(chat, principal.getId()));
    }

    @GetMapping("/{id}")
    public ChatDetailsResponse get(@AuthenticationPrincipal ChatUserPrincipal principal,
                                   @PathVariable long id) {
        Chat chat = chatService.getChatForUser(id, principal.getId());
        return ChatDetailsResponse.from(chat, principal.getId());
    }

    @PatchMapping("/{id}")
    public ChatDetailsResponse update(@AuthenticationPrincipal ChatUserPrincipal principal,
                                      @PathVariable long id,
                                      @Valid @RequestBody UpdateChatRequest request) {
        Chat chat = chatService.updateChat(
                id,
                principal.getId(),
                request.title(),
                request.description()
        );
        return ChatDetailsResponse.from(chat, principal.getId());
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@AuthenticationPrincipal ChatUserPrincipal principal,
                       @PathVariable long id) {
        chatService.deleteChat(id, principal.getId());
    }

    @GetMapping("/{id}/members")
    public List<ChatMemberResponse> members(@AuthenticationPrincipal ChatUserPrincipal principal,
                                            @PathVariable long id) {
        Chat chat = chatService.getChatForUser(id, principal.getId());
        return chat.getMembers().stream()
                .map(member -> ChatMemberResponse.from(
                        member,
                        chat.isBanned(member.user().getId())
                ))
                .toList();
    }

    @GetMapping("/{id}/presence")
    public List<UUID> presence(@AuthenticationPrincipal ChatUserPrincipal principal,
                               @PathVariable long id) {
        Chat chat = chatService.getChatForUser(id, principal.getId());
        return chat.getUsers().stream()
                .map(user -> user.getId())
                .filter(presenceService::isOnline)
                .toList();
    }

    @PostMapping("/{id}/members")
    public ChatDetailsResponse addMember(@AuthenticationPrincipal ChatUserPrincipal principal,
                                         @PathVariable long id,
                                         @Valid @RequestBody AddMemberRequest request) {
        Chat chat = chatService.addUserToChat(id, principal.getId(), request.userId());
        return ChatDetailsResponse.from(chat, principal.getId());
    }

    @DeleteMapping("/{id}/members/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void removeMember(@AuthenticationPrincipal ChatUserPrincipal principal,
                             @PathVariable long id,
                             @PathVariable UUID userId) {
        chatService.removeUserFromChat(id, principal.getId(), userId);
    }

    @PostMapping("/{id}/leave")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void leave(@AuthenticationPrincipal ChatUserPrincipal principal,
                      @PathVariable long id) {
        chatService.leaveChat(id, principal.getId());
    }

    @GetMapping("/{id}/bans")
    public List<UserResponse> bans(@AuthenticationPrincipal ChatUserPrincipal principal,
                                   @PathVariable long id) {
        return chatService.getBannedUsers(id, principal.getId()).stream()
                .map(UserResponse::from)
                .toList();
    }

    @PostMapping("/{id}/bans")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void ban(@AuthenticationPrincipal ChatUserPrincipal principal,
                    @PathVariable long id,
                    @Valid @RequestBody BanUserRequest request) {
        chatService.banUser(id, principal.getId(), request.userId());
    }

    @DeleteMapping("/{id}/bans/{userId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void unban(@AuthenticationPrincipal ChatUserPrincipal principal,
                      @PathVariable long id,
                      @PathVariable UUID userId) {
        chatService.unbanUser(id, principal.getId(), userId);
    }
}
