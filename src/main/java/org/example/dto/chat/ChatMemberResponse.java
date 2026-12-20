package org.example.dto.chat;

import org.example.model.ChatMember;
import org.example.model.ChatRole;

import java.time.Instant;
import java.util.UUID;

public record ChatMemberResponse(
        UUID userId,
        String username,
        String displayName,
        ChatRole role,
        Instant joinedAt,
        boolean banned
) {

    public static ChatMemberResponse from(ChatMember member) {
        return from(member, false);
    }

    public static ChatMemberResponse from(ChatMember member, boolean banned) {
        return new ChatMemberResponse(
                member.user().getId(),
                member.user().getUsername(),
                member.user().getDisplayName(),
                member.role(),
                member.joinedAt(),
                banned
        );
    }
}
