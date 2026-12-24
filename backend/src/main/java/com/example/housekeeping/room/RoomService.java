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

    record Change(Room.Status status, Long expectedVersion, String actionId) {
        Change {
            if (status == null || expectedVersion == null || expectedVersion < 0
                    || actionId == null || !actionId.matches("[a-zA-Z0-9_-]{1,64}")) {
                throw new IllegalArgumentException("INVALID_REQUEST");
            }
        }
    }

    static class Conflict extends RuntimeException {
        Conflict(String code) { super(code); }
    }

    @Transactional
    Snapshot change(String staffId, String id, Change change) {
        Assignment assignment = assignments.findByStaffIdAndRoomId(staffId, id)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.NOT_FOUND));
        if (assignment.room().version() != change.expectedVersion()) {
            throw new Conflict("STALE_VERSION");
        }
        assignment.room().transition(change.status(), false);
        assignments.flush();
        return Snapshot.from(assignment);
    }
}
