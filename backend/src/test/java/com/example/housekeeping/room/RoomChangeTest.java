package com.example.housekeeping.room;

import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.DefaultApplicationArguments;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;

import static org.assertj.core.api.Assertions.*;
import static com.example.housekeeping.room.Room.Status.*;

@SpringBootTest(properties = "spring.datasource.url=jdbc:h2:mem:changes")
class RoomChangeTest {
    private final com.example.housekeeping.auth.StaffIdentity housekeeper =
            new com.example.housekeeping.auth.StaffIdentity("staff-001", "staff-01");
    @Autowired RoomService rooms;
    @Autowired JdbcTemplate sql;
    @Autowired InspectionFixture inspection;

    @Test
    void concurrentRetriesCommitOneEventAndReplayTheExactSnapshot() throws Exception {
        var start = new RoomService.Change(CLEANING, 0L, "operation-one");
        var gate = new CyclicBarrier(2);
        java.util.concurrent.Callable<RoomService.Snapshot> call = () -> {
            gate.await(5, TimeUnit.SECONDS);
            return rooms.change(housekeeper, "r1", start);
        };
        try (var pool = Executors.newFixedThreadPool(2)) {
            var first = pool.submit(call);
            var second = pool.submit(call);
            var result = first.get(10, TimeUnit.SECONDS);
            assertThat(second.get(10, TimeUnit.SECONDS)).isEqualTo(result);
            assertThat(result.version()).isOne();
            assertThat(sql.queryForObject("select count(*) from room_event", Integer.class)).isOne();
            rooms.change(housekeeper, "r1", new RoomService.Change(READY, 1L, "operation-two"));
            assertThat(rooms.change(housekeeper, "r1", start)).isEqualTo(result);
            assertThatThrownBy(() -> rooms.change(housekeeper, "r1",
                    new RoomService.Change(READY, 1L, "operation-one"))).hasMessage("ACTION_ID_REUSED");
            assertThat(rooms.detail(housekeeper, "r1").orElseThrow().version()).isEqualTo(2);
            assertThat(sql.queryForObject("select count(*) from room_event", Integer.class)).isEqualTo(2);
        }
    }

    @Test
    void fixtureAdvancesOnlyReadyRooms() {
        inspection.run(new DefaultApplicationArguments("--inspect-room=r3"));
        var current = rooms.detail(housekeeper, "r3").orElseThrow();
        assertThat(current.status()).isEqualTo(INSPECTED);
        assertThat(current.version()).isOne();
    }
}
