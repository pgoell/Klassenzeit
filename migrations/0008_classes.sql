CREATE TABLE tracks (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    school bigint NOT NULL REFERENCES schools ON DELETE CASCADE,
    name text NOT NULL,
    UNIQUE (school, name),
    UNIQUE (school, id)
);

CREATE TABLE curricula (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    school bigint NOT NULL,
    term bigint NOT NULL,
    track bigint NOT NULL,
    first_grade smallint NOT NULL CHECK (first_grade > 0),
    last_grade smallint NOT NULL CHECK (last_grade BETWEEN first_grade AND 13),
    FOREIGN KEY (school, track) REFERENCES tracks (school, id) DEFERRABLE INITIALLY DEFERRED,
    FOREIGN KEY (school, term) REFERENCES terms (school, id) ON DELETE CASCADE,
    UNIQUE (term, track, first_grade),
    UNIQUE (term, id),
    UNIQUE (school, id)
);

CREATE TABLE curriculum_subjects (
    school bigint NOT NULL,
    curriculum bigint NOT NULL,
    subject bigint NOT NULL,
    hours numeric(4, 2) NOT NULL CHECK (hours > 0),
    PRIMARY KEY (curriculum, subject),
    FOREIGN KEY (school, curriculum) REFERENCES curricula (school, id) ON DELETE CASCADE,
    FOREIGN KEY (school, subject) REFERENCES subjects (school, id) DEFERRABLE INITIALLY DEFERRED
);
CREATE INDEX curriculum_subjects_subject ON curriculum_subjects (subject);

CREATE TABLE classes (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    school bigint NOT NULL,
    term bigint NOT NULL,
    curriculum bigint NOT NULL,
    name text NOT NULL,
    room bigint,
    FOREIGN KEY (school, term) REFERENCES terms (school, id) ON DELETE CASCADE,
    FOREIGN KEY (school, room) REFERENCES rooms (school, id) DEFERRABLE INITIALLY DEFERRED,
    FOREIGN KEY (term, curriculum) REFERENCES curricula (term, id) DEFERRABLE INITIALLY DEFERRED,
    UNIQUE (term, name),
    UNIQUE (term, id)
);
CREATE INDEX classes_curriculum ON classes (curriculum);
CREATE INDEX classes_room ON classes (room);

CREATE TABLE class_teachers (
    term bigint NOT NULL,
    class bigint NOT NULL,
    teacher bigint NOT NULL,
    PRIMARY KEY (class, teacher),
    FOREIGN KEY (term, class) REFERENCES classes (term, id) ON DELETE CASCADE,
    FOREIGN KEY (term, teacher) REFERENCES teacher_terms ON DELETE CASCADE
);
CREATE INDEX class_teachers_teacher ON class_teachers (term, teacher);
