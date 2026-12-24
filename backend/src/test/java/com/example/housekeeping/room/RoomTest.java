package com.example.housekeeping.room;

import java.time.Instant;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.*;
import static com.example.housekeeping.room.Room.Status.*;

class RoomTest {
    @Test
    void onlyForwardStepsWithTheCorrectActor() {
        Room room = new Room("test", "101", PENDING, Instant.EPOCH);
        assertThatThrownBy(() -> room.transition(READY, false)).isInstanceOf(IllegalArgumentException.class);
        assertThat(room.updatedAt()).isEqualTo(Instant.EPOCH);
        room.transition(CLEANING, false);
        assertThatThrownBy(() -> room.transition(PENDING, false)).isInstanceOf(IllegalArgumentException.class);
        room.transition(READY, false);
        assertThatThrownBy(() -> room.transition(INSPECTED, false)).isInstanceOf(IllegalArgumentException.class);
        room.transition(INSPECTED, true);
        assertThat(room.status()).isEqualTo(INSPECTED);
        assertThatThrownBy(() -> room.transition(READY, false)).isInstanceOf(IllegalArgumentException.class);
    }
}
