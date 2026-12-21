package org.example.service;

import org.example.repository.view.RoomSummary;

import java.util.List;

public record RoomPage(List<RoomSummary> rooms, long total, int page, int size) {
}
