CREATE TABLE rooms (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    school bigint NOT NULL REFERENCES schools ON DELETE CASCADE,
    name text NOT NULL,
    units_at_once smallint NOT NULL CHECK (units_at_once > 0),
    UNIQUE (school, name),
    UNIQUE (school, id)
);

CREATE TABLE subject_rooms (
    school bigint NOT NULL,
    subject bigint NOT NULL,
    room bigint NOT NULL,
    PRIMARY KEY (subject, room),
    FOREIGN KEY (school, subject) REFERENCES subjects (school, id) ON DELETE CASCADE,
    FOREIGN KEY (school, room) REFERENCES rooms (school, id) ON DELETE CASCADE
);
CREATE INDEX subject_rooms_room ON subject_rooms (room);
