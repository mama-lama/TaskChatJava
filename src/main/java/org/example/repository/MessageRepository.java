package org.example.repository;

import java.util.List;
import java.util.Optional;

import org.example.model.Message;
import org.example.model.User;
import org.example.repository.view.MessagePreview;

public interface MessageRepository {

    Message create(long chatId, User sender, String text);

    Optional<Message> findById(long messageId);

    List<Message> page(long chatId, Long beforeId, Long afterId, int limit);

    void updateText(long messageId, String text);

    void softDelete(long messageId);

    Optional<MessagePreview> findLastMessage(long chatId);
}
