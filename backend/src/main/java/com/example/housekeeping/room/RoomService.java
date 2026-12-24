package com.example.housekeeping.room;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@Transactional(readOnly = true)
class RoomService {
    private final Assignments assignments;

    private final JdbcTemplate database;

    RoomService(Assignments assignments, JdbcTemplate database) {
        this.database = database;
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
        // Serialize this demo actor's action IDs through commit, including across rooms.
        database.queryForList("SELECT id FROM staff WHERE id = ? FOR UPDATE", staffId);
        Assignment assignment = assignments.findByStaffIdAndRoomId(staffId, id)
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.NOT_FOUND));
        var prior = database.query("""
                SELECT * FROM room_event WHERE staff_id = ? AND action_id = ?
                """, (row, index) -> {
            if (!id.equals(row.getString("room_id"))
                    || !change.status().name().equals(row.getString("status"))
                    || change.expectedVersion() != row.getLong("expected_version")) {
                throw new Conflict("ACTION_ID_REUSED");
            }
            return new Snapshot(id, row.getString("room_number"),
                    Assignment.Priority.valueOf(row.getString("priority")), change.status(),
                    Instant.parse(row.getString("updated_at")), row.getLong("result_version"));
        }, staffId, change.actionId());
        if (!prior.isEmpty()) return prior.getFirst();
        if (assignment.room().version() != change.expectedVersion()) {
            throw new Conflict("STALE_VERSION");
        }
        assignment.room().transition(change.status(), false);
        assignments.flush();
        Snapshot result = Snapshot.from(assignment);
        database.update("""
                INSERT INTO room_event (staff_id, action_id, room_id, expected_version, status,
                    room_number, priority, updated_at, result_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, staffId, change.actionId(), id, change.expectedVersion(), result.status().name(),
                result.number(), result.priority().name(), result.updatedAt().toString(), result.version());
        return result;
    }
}
