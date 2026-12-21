package org.example.controller;

import jakarta.validation.Valid;
import org.example.dto.chat.ChatDetailsResponse;
import org.example.dto.chat.CreateRoomRequest;
import org.example.model.Chat;
import org.example.model.RoomChat;
import org.example.security.ChatUserPrincipal;
import org.example.service.ChatService;
import org.example.service.RoomPage;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/rooms")
public class RoomController {

    private final ChatService chatService;

    public RoomController(ChatService chatService) {
        this.chatService = chatService;
    }

    @GetMapping
    public RoomPage list(@AuthenticationPrincipal ChatUserPrincipal principal,
                         @RequestParam(name = "search", defaultValue = "") String search,
                         @RequestParam(defaultValue = "0") int page,
                         @RequestParam(defaultValue = "20") int size) {
        return chatService.listRooms(principal.getId(), search, page, size);
    }

    @PostMapping
    public ResponseEntity<ChatDetailsResponse> create(@AuthenticationPrincipal ChatUserPrincipal principal,
                                                      @Valid @RequestBody CreateRoomRequest request) {
        RoomChat room = chatService.createRoom(
                principal.getId(),
                request.title(),
                request.description()
        );
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ChatDetailsResponse.from(room, principal.getId()));
    }

    @PostMapping("/{id}/join")
    public ChatDetailsResponse join(@AuthenticationPrincipal ChatUserPrincipal principal,
                                    @PathVariable long id) {
        Chat chat = chatService.joinRoom(id, principal.getId());
        return ChatDetailsResponse.from(chat, principal.getId());
    }
}
