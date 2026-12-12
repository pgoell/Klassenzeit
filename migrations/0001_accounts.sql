CREATE TABLE accounts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    email text NOT NULL UNIQUE,
    password text NOT NULL,
    created timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sessions (
    token bytea PRIMARY KEY,
    account bigint NOT NULL REFERENCES accounts ON DELETE CASCADE,
    expires timestamptz NOT NULL
);
CREATE INDEX sessions_account ON sessions (account);

CREATE TABLE links (
    token bytea PRIMARY KEY,
    email text NOT NULL,
    expires timestamptz NOT NULL
);
CREATE INDEX links_email ON links (email);

CREATE TABLE attempts (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    who text NOT NULL,
    at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX attempts_who_at ON attempts (who, at);
CREATE INDEX attempts_at ON attempts (at);
