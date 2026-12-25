package com.example.housekeeping.room;

import com.example.housekeeping.auth.StaffIdentity;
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

    // Keep completed rooms visible for conflict review and lost-response retries.
    private static final List<Room.Status> INSPECTION_STATES = List.of(Room.Status.READY, Room.Status.INSPECTED);

    List<Snapshot> list(StaffIdentity actor) {
        var visible = actor.canInspect()
                ? assignments.findByRoomStatusInOrderByPriorityAscRoomRoomNumberAsc(INSPECTION_STATES)
                : assignments.findByStaffIdOrderByPriorityAscRoomRoomNumberAsc(actor.staffId());
        return visible.stream().map(Snapshot::from).toList();
    }

    private Optional<Assignment> visibleRoom(StaffIdentity actor, String id) {
        if (!actor.canInspect()) return assignments.findByStaffIdAndRoomId(actor.staffId(), id);
        return assignments.findById(id).filter(a -> INSPECTION_STATES.contains(a.room().status()));
    }

    Optional<Snapshot> detail(StaffIdentity actor, String id) {
        return visibleRoom(actor, id).map(Snapshot::from);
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
    Snapshot change(StaffIdentity actor, String id, Change change) {
        String staffId = actor.staffId();
        // Serialize this demo actor's action IDs through commit, including across rooms.
        database.queryForList("SELECT id FROM staff WHERE id = ? FOR UPDATE", staffId);
        if (database.queryForObject("SELECT COUNT(*) FROM issue WHERE staff_id=? AND action_id=?",
                Integer.class, staffId, change.actionId()) != 0) throw new Conflict("ACTION_ID_REUSED");
        Assignment assignment = visibleRoom(actor, id)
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
        assignment.room().transition(change.status(), actor.canInspect());
        assignments.flush();
        Snapshot result = Snapshot.from(assignment);
        database.update("""
                INSERT INTO room_event (staff_id, action_id, room_id, expected_version, status,
                    room_number, priority, updated_at, result_version) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """, staffId, change.actionId(), id, change.expectedVersion(), result.status().name(),
                result.number(), result.priority().name(), result.updatedAt().toString(), result.version());
        return result;
    }

    record Receipt(String reference) {}

    @Transactional
    Receipt report(String staffId, Issue issue) {
        database.queryForList("SELECT id FROM staff WHERE id = ? FOR UPDATE", staffId);
        Assignment assignment = assignments.findByStaffIdAndRoomId(staffId, issue.roomId())
                .orElseThrow(() -> new org.springframework.web.server.ResponseStatusException(
                        org.springframework.http.HttpStatus.NOT_FOUND));
        if (database.queryForObject("SELECT COUNT(*) FROM room_event WHERE staff_id=? AND action_id=?",
                Integer.class, staffId, issue.actionId()) != 0) throw new Conflict("ACTION_ID_REUSED");
        var previous = database.query("SELECT * FROM issue WHERE staff_id=? AND action_id=?", (row, index) -> {
            if (!issue.roomId().equals(row.getString("room_id"))
                    || issue.expectedVersion() != row.getLong("expected_version")
                    || !issue.category().name().equals(row.getString("category"))
                    || !issue.notes().equals(row.getString("notes"))
                    || !java.util.Objects.equals(issue.photoType(), row.getString("photo_type"))
                    || !java.util.Arrays.equals(issue.photo(), row.getBytes("photo"))) {
                throw new Conflict("ACTION_ID_REUSED");
            }
            return new Receipt(row.getString("issue_reference"));
        }, staffId, issue.actionId());
        if (!previous.isEmpty()) return previous.getFirst();
        if (assignment.room().version() != issue.expectedVersion()) throw new Conflict("STALE_VERSION");
        String reference = "ISS-" + java.util.UUID.randomUUID();
        database.update("""
                INSERT INTO issue (issue_reference, staff_id, room_id, action_id, expected_version, category,
                    notes, photo_type, photo, accepted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
                """, reference, staffId, issue.roomId(), issue.actionId(), issue.expectedVersion(),
                issue.category().name(), issue.notes(), issue.photoType(), issue.photo());
        return new Receipt(reference);
    }
}
