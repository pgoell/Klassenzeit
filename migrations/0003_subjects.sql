CREATE TABLE subjects (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    school bigint NOT NULL REFERENCES schools ON DELETE CASCADE,
    name text NOT NULL,
    UNIQUE (school, name)
);
