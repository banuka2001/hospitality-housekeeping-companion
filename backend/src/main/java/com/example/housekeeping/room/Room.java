package com.example.housekeeping.room;

import java.time.Instant;

import jakarta.persistence.*;

@Entity
class Room {
    enum Status { PENDING, CLEANING, READY, INSPECTED }

    @Id
    private String id;
    private String roomNumber;
    @Enumerated(EnumType.STRING)
    private Status status;
    private Instant updatedAt;
    @Version
    private Long version;

    protected Room() {}

    Room(String id, String roomNumber, Status status, Instant updatedAt) {
        this.id = id;
        this.roomNumber = roomNumber;
        this.status = status;
        this.updatedAt = updatedAt;
    }

    String id() { return id; }
    String number() { return roomNumber; }
    Status status() { return status; }
    Instant updatedAt() { return updatedAt; }
    long version() { return version; }
}
