CREATE TABLE IF NOT EXISTS staff (
    id VARCHAR(32) PRIMARY KEY,
    username VARCHAR(64) NOT NULL UNIQUE,
    password_hash VARCHAR(100) NOT NULL
);

-- Upgrade existing file-based fixtures without discarding assignments or events.
ALTER TABLE staff ADD COLUMN IF NOT EXISTS staff_role VARCHAR(16) DEFAULT 'STAFF' NOT NULL;

CREATE TABLE IF NOT EXISTS room (
    id VARCHAR(32) PRIMARY KEY,
    room_number VARCHAR(16) NOT NULL UNIQUE,
    status VARCHAR(16) NOT NULL,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
    version BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS assignment (
    room_id VARCHAR(32) PRIMARY KEY REFERENCES room(id),
    staff_id VARCHAR(32) NOT NULL REFERENCES staff(id),
    priority VARCHAR(16) NOT NULL
);

CREATE TABLE IF NOT EXISTS room_event (
    staff_id VARCHAR(32) NOT NULL REFERENCES staff(id),
    action_id VARCHAR(64) NOT NULL,
    room_id VARCHAR(32) NOT NULL REFERENCES room(id),
    expected_version BIGINT NOT NULL,
    status VARCHAR(16) NOT NULL,
    room_number VARCHAR(16) NOT NULL,
    priority VARCHAR(16) NOT NULL,
    updated_at VARCHAR(40) NOT NULL,
    result_version BIGINT NOT NULL,
    PRIMARY KEY (staff_id, action_id),
    UNIQUE (room_id, result_version)
);

CREATE TABLE IF NOT EXISTS issue (
    issue_reference VARCHAR(40) PRIMARY KEY,
    staff_id VARCHAR(32) NOT NULL REFERENCES staff(id),
    room_id VARCHAR(32) NOT NULL REFERENCES room(id),
    action_id VARCHAR(64) NOT NULL,
    expected_version BIGINT NOT NULL,
    category VARCHAR(32) NOT NULL,
    notes VARCHAR(300) NOT NULL,
    photo_type VARCHAR(16),
    photo BLOB,
    accepted_at TIMESTAMP WITH TIME ZONE NOT NULL,
    UNIQUE (staff_id, action_id)
);
