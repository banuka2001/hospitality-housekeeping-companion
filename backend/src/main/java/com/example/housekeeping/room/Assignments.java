package com.example.housekeeping.room;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;

interface Assignments extends JpaRepository<Assignment, String> {
    List<Assignment> findByStaffIdOrderByPriorityAscRoomRoomNumberAsc(String staffId);
    List<Assignment> findByRoomStatusInOrderByPriorityAscRoomRoomNumberAsc(List<Room.Status> statuses);
    Optional<Assignment> findByStaffIdAndRoomId(String staffId, String roomId);
}
