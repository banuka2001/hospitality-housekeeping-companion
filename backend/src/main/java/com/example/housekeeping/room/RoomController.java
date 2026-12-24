package com.example.housekeeping.room;

import java.util.List;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.multipart.MultipartFile;

import com.example.housekeeping.auth.StaffIdentity;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

@RestController
class RoomController {
    private final RoomService rooms;

    RoomController(RoomService rooms) {
        this.rooms = rooms;
    }

    @GetMapping("/me/rooms")
    List<RoomService.Snapshot> list(@AuthenticationPrincipal StaffIdentity staff) {
        return rooms.list(staff.staffId());
    }

    @GetMapping("/rooms/{id}")
    ResponseEntity<RoomService.Snapshot> detail(@AuthenticationPrincipal StaffIdentity staff,
                                                 @PathVariable String id) {
        return ResponseEntity.of(rooms.detail(staff.staffId(), id));
    }

    @PatchMapping("/rooms/{id}/status")
    RoomService.Snapshot change(@AuthenticationPrincipal StaffIdentity staff, @PathVariable String id,
                                @RequestBody RoomService.Change change) {
        return rooms.change(staff.staffId(), id, change);
    }

    @PostMapping(value = "/issues", consumes = "multipart/form-data")
    RoomService.Receipt report(@AuthenticationPrincipal StaffIdentity staff,
            @RequestParam String actionId, @RequestParam String roomId, @RequestParam long expectedVersion,
            @RequestParam Issue.Category category, @RequestParam String notes,
            @RequestParam(required = false) MultipartFile photo) throws java.io.IOException {
        return rooms.report(staff.staffId(), new Issue(actionId, roomId, expectedVersion, category, notes,
                photo == null ? null : photo.getContentType(), photo == null ? null : photo.getBytes()));
    }

    @ExceptionHandler({RoomService.Conflict.class, org.springframework.dao.OptimisticLockingFailureException.class})
    ResponseEntity<Problem> conflict(Exception error) {
        String code = error instanceof RoomService.Conflict ? error.getMessage() : "STALE_VERSION";
        return ResponseEntity.status(409).body(new Problem(code));
    }

    record Problem(String code) {}

    @ExceptionHandler({HttpMessageNotReadableException.class, IllegalArgumentException.class})
    ResponseEntity<Problem> invalid(Exception error) {
        String code = "INVALID_TRANSITION".equals(error.getMessage()) ? "INVALID_TRANSITION" : "INVALID_REQUEST";
        return ResponseEntity.badRequest().body(new Problem(code));
    }
}
