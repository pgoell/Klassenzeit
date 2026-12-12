ALTER TABLE subjects ADD UNIQUE (school, id);

CREATE TABLE teachers (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    school bigint NOT NULL REFERENCES schools ON DELETE CASCADE,
    name text NOT NULL,
    short text NOT NULL,
    UNIQUE (school, short),
    UNIQUE (school, id)
);

CREATE TABLE teacher_subjects (
    school bigint NOT NULL,
    teacher bigint NOT NULL,
    subject bigint NOT NULL,
    PRIMARY KEY (teacher, subject),
    FOREIGN KEY (school, teacher) REFERENCES teachers (school, id) ON DELETE CASCADE,
    FOREIGN KEY (school, subject) REFERENCES subjects (school, id) ON DELETE CASCADE
);
CREATE INDEX teacher_subjects_subject ON teacher_subjects (subject);

CREATE TABLE teacher_terms (
    school bigint NOT NULL,
    term bigint NOT NULL,
    teacher bigint NOT NULL,
    hours numeric(4, 2) NOT NULL CHECK (hours >= 0),
    PRIMARY KEY (term, teacher),
    FOREIGN KEY (school, term) REFERENCES terms (school, id) ON DELETE CASCADE,
    FOREIGN KEY (school, teacher) REFERENCES teachers (school, id) ON DELETE CASCADE
);
CREATE INDEX teacher_terms_teacher ON teacher_terms (teacher);

CREATE TABLE teacher_absences (
    term bigint NOT NULL,
    teacher bigint NOT NULL,
    weekday smallint NOT NULL,
    period smallint NOT NULL,
    PRIMARY KEY (term, teacher, weekday, period),
    FOREIGN KEY (term, teacher) REFERENCES teacher_terms ON DELETE CASCADE,
    FOREIGN KEY (term, weekday, period) REFERENCES periods ON DELETE CASCADE
);
