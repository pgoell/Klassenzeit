ALTER TABLE classes ADD UNIQUE (school, id);

CREATE TABLE class_subjects (
    school bigint NOT NULL,
    class bigint NOT NULL,
    subject bigint NOT NULL,
    hours numeric(4, 2) NOT NULL CHECK (hours >= 0),
    PRIMARY KEY (class, subject),
    FOREIGN KEY (school, class) REFERENCES classes (school, id) ON DELETE CASCADE,
    FOREIGN KEY (school, subject) REFERENCES subjects (school, id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX class_subjects_subject ON class_subjects (subject);
