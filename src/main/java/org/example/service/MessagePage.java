package org.example.service;

import org.example.model.Message;

import java.util.List;

public record MessagePage(List<Message> messages, boolean hasMore) {
}
