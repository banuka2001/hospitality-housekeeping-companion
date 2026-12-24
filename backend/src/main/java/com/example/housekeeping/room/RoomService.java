package com.example.housekeeping.room;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class RoomService {
    private final Assignments assignments;

    RoomService(Assignments assignments) {
        this.assignments = assignments;
    }

    record Snapshot(String id, String number, Assignment.Priority priority, Room.Status status,
                    Instant updatedAt, long version) {
        static Snapshot from(Assignment assignment) {
            Room room = assignment.room();
            return new Snapshot(room.id(), room.number(), assignment.priority(), room.status(),
                    room.updatedAt(), room.version());
        }
    }

    List<Snapshot> list(String staffId) {
        return assignments.findByStaffIdOrderByPriorityAscRoomRoomNumberAsc(staffId)
                .stream().map(Snapshot::from).toList();
    }

    Optional<Snapshot> detail(String staffId, String id) {
        return assignments.findByStaffIdAndRoomId(staffId, id).map(Snapshot::from);
    }
}
