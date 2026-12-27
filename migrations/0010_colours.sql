ALTER TABLE schools
    ADD COLUMN colour_by text NOT NULL DEFAULT 'subjects'
    CHECK (colour_by IN ('subjects', 'teachers'));

ALTER TABLE teachers
    ADD COLUMN colour text
    CHECK (colour ~ '^#[0-9a-f]{6}$');
