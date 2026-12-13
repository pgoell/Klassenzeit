ALTER TABLE rooms ADD COLUMN limited boolean NOT NULL DEFAULT false;

CREATE TABLE room_lessons (
    school bigint NOT NULL,
    term bigint NOT NULL,
    room bigint NOT NULL,
    weekday smallint NOT NULL,
    period smallint NOT NULL,
    PRIMARY KEY (room, term, weekday, period),
    FOREIGN KEY (school, room) REFERENCES rooms (school, id) ON DELETE CASCADE,
    FOREIGN KEY (school, term) REFERENCES terms (school, id) ON DELETE CASCADE,
    FOREIGN KEY (term, weekday, period) REFERENCES periods ON DELETE CASCADE
);
CREATE INDEX room_lessons_period ON room_lessons (term, weekday, period);
