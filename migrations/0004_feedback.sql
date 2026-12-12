CREATE TABLE feedback (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    school bigint NOT NULL REFERENCES schools ON DELETE CASCADE,
    account bigint NOT NULL REFERENCES accounts ON DELETE CASCADE,
    page text NOT NULL,
    words text NOT NULL,
    recording text CHECK (recording LIKE 'data:audio/%'),
    sent timestamptz NOT NULL DEFAULT now(),
    CHECK (words <> '' OR recording IS NOT NULL)
);
CREATE INDEX feedback_school ON feedback (school);
CREATE INDEX feedback_account ON feedback (account, sent);
