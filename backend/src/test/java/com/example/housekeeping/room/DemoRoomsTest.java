package com.example.housekeeping.room;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:roomtest")
@Transactional
class DemoRoomsTest {
    @Autowired Assignments assignments;
    @Autowired DemoRooms initializer;
    @Autowired JdbcTemplate database;
    @Autowired jakarta.persistence.EntityManager entities;

    @Test
    void repeatableAssignmentsAndExplicitReset() {
        for (int i = 0; i < 2; i++) {
            assertThat(assignments.count()).isEqualTo(5);
            assertThat(assignments.findByStaffIdOrderByPriorityAscRoomRoomNumberAsc("staff-001"))
                    .extracting(a -> a.room().number()).containsExactly("204", "201", "208");
            assertThat(assignments.findByStaffIdOrderByPriorityAscRoomRoomNumberAsc("staff-002"))
                    .extracting(a -> a.room().number()).containsExactly("309", "305");
            entities.clear();
            database.update("delete from assignment where room_id = 'r1'");
            initializer.run(new DefaultApplicationArguments());
            assertThat(assignments.count()).isEqualTo(4);
            initializer.run(new DefaultApplicationArguments("--reset-demo-rooms"));
        }
        assertThat(assignments.count()).isEqualTo(5);
    }
}
