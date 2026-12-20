package org.example.controller;

import jakarta.validation.Valid;
import org.example.dto.message.MarkReadRequest;
import org.example.dto.message.MessagePageResponse;
import org.example.dto.message.MessageResponse;
import org.example.dto.message.SendMessageRequest;
import org.example.model.Message;
import org.example.security.ChatUserPrincipal;
import org.example.service.ChatService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.messaging.simp.SimpMessagingTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/chats/{chatId}")
public class MessageController {

    private final ChatService chatService;
    private final SimpMessagingTemplate messagingTemplate;

    public MessageController(ChatService chatService, SimpMessagingTemplate messagingTemplate) {
        this.chatService = chatService;
        this.messagingTemplate = messagingTemplate;
    }

    @GetMapping("/messages")
    public MessagePageResponse page(@AuthenticationPrincipal ChatUserPrincipal principal,
                                    @PathVariable long chatId,
                                    @RequestParam(required = false) Long beforeId,
                                    @RequestParam(required = false) Long afterId,
                                    @RequestParam(defaultValue = "50") int limit) {
        return MessagePageResponse.from(
                chatService.getMessages(chatId, principal.getId(), beforeId, afterId, limit)
        );
    }

    @PostMapping("/messages")
    public ResponseEntity<MessageResponse> send(@AuthenticationPrincipal ChatUserPrincipal principal,
                                                @PathVariable long chatId,
                                                @Valid @RequestBody SendMessageRequest request) {
        Message message = chatService.sendMessage(chatId, principal.getId(), request.text());
        MessageResponse response = MessageResponse.from(message);
        messagingTemplate.convertAndSend("/topic/chats/" + chatId, response);
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/read")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void markRead(@AuthenticationPrincipal ChatUserPrincipal principal,
                         @PathVariable long chatId,
                         @Valid @RequestBody MarkReadRequest request) {
        chatService.markRead(chatId, principal.getId(), request.messageId());
    }
}
