CREATE TABLE terms (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    school bigint NOT NULL REFERENCES schools ON DELETE CASCADE,
    starts date NOT NULL,
    ends date NOT NULL CHECK (ends > starts),
    UNIQUE (school),
    UNIQUE (school, id)
);

CREATE TABLE periods (
    term bigint NOT NULL REFERENCES terms ON DELETE CASCADE,
    weekday smallint NOT NULL CHECK (weekday BETWEEN 1 AND 6),
    number smallint NOT NULL CHECK (number > 0),
    starts time NOT NULL,
    ends time NOT NULL CHECK (ends > starts),
    PRIMARY KEY (term, weekday, number)
);
