package org.example.dto.chat;

import org.example.dto.user.UserResponse;
import org.example.model.Chat;
import org.example.model.ChatMember;
import org.example.model.ChatType;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record ChatDetailsResponse(
        long id,
        ChatType type,
        String title,
        String description,
        UUID ownerId,
        Instant createdAt,
        Integer maxUsers,
        boolean owner,
        boolean banned,
        List<ChatMemberResponse> members,
        UserResponse peer
) {

    public static ChatDetailsResponse from(Chat chat, UUID currentUserId) {
        UserResponse peer = null;
        if (chat.getType() == ChatType.PRIVATE) {
            peer = chat.getMembers().stream()
                    .map(ChatMember::user)
                    .filter(user -> !user.getId().equals(currentUserId))
                    .findFirst()
                    .map(UserResponse::from)
                    .orElse(null);
        }

        Integer maxUsers = chat.getType() == ChatType.GROUP ? chat.getMaxUsers() : null;
        String title = chat.getType() == ChatType.PRIVATE ? null : chat.getTitle();
        UUID ownerId = chat.getType() == ChatType.PRIVATE ? null : chat.getOwnerId();

        return new ChatDetailsResponse(
                chat.getId(),
                chat.getType(),
                title,
                chat.getDescription(),
                ownerId,
                chat.getCreatedAt(),
                maxUsers,
                chat.getType() != ChatType.PRIVATE && chat.isOwner(currentUserId),
                chat.isBanned(currentUserId),
                chat.getMembers().stream()
                        .map(member -> new ChatMemberResponse(
                                member.user().getId(),
                                member.user().getUsername(),
                                member.user().getDisplayName(),
                                chat.getType() == ChatType.PRIVATE
                                        ? org.example.model.ChatRole.MEMBER
                                        : member.role(),
                                member.joinedAt(),
                                chat.isBanned(member.user().getId())
                        ))
                        .toList(),
                peer
        );
    }
}
