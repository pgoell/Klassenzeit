//! Everything a school has entered, in one answer. It is small, and most pages need most of
//! it: a teacher has subjects, a class has a room.

use axum::{
    Router,
    extract::State,
    http::{StatusCode, header::CONTENT_TYPE},
    response::IntoResponse,
    routing::get,
};
use sqlx::PgPool;

use super::{Planning, Schools, internal};

pub(super) fn routes() -> Router<Schools> {
    Router::new().route("/schools/{school}/data", get(data))
}

/// The lesson times are the same on most days, so weekdays with the same time share a row.
const DATA: &str = r#"
SELECT json_build_object(
    'colour_by', (SELECT colour_by FROM schools WHERE id = $1),
    'subjects', (
        SELECT coalesce(json_agg(json_build_object('id', id, 'name', name)
                                 ORDER BY name COLLATE "de-x-icu", id), '[]')
        FROM subjects WHERE school = $1
    ),
    'classes', (
        SELECT coalesce(json_agg(json_build_object(
            'id', id, 'name', name, 'curriculum', curriculum, 'room', room,
            'teachers', (
                SELECT coalesce(json_agg(teacher ORDER BY teachers.name COLLATE "de-x-icu"), '[]')
                FROM class_teachers JOIN teachers ON teachers.id = teacher
                WHERE class = classes.id
            ),
            'subjects', (
                SELECT coalesce(json_agg(json_build_object('subject', subject, 'hours', hours)
                                         ORDER BY subjects.name COLLATE "de-x-icu"), '[]')
                FROM class_subjects JOIN subjects ON subjects.id = subject
                WHERE class = classes.id
            )
        ) ORDER BY substring(name FROM '\d+')::numeric, name COLLATE "de-x-icu", id), '[]')
        FROM classes WHERE school = $1
    ),
    'curricula', (
        SELECT coalesce(json_agg(json_build_object(
            'id', curricula.id, 'track', tracks.name,
            'first_grade', first_grade, 'last_grade', last_grade,
            'subjects', (
                SELECT coalesce(json_agg(json_build_object('subject', subject, 'hours', hours)
                                         ORDER BY subjects.name COLLATE "de-x-icu"), '[]')
                FROM curriculum_subjects JOIN subjects ON subjects.id = subject
                WHERE curriculum = curricula.id
            )
        ) ORDER BY tracks.name COLLATE "de-x-icu", first_grade), '[]')
        FROM curricula JOIN tracks ON tracks.id = track WHERE curricula.school = $1
    ),
    'rooms', (
        SELECT coalesce(json_agg(json_build_object(
            'id', id, 'name', name, 'units_at_once', units_at_once,
            'subjects', (
                SELECT coalesce(json_agg(subject ORDER BY subjects.name COLLATE "de-x-icu"), '[]')
                FROM subject_rooms JOIN subjects ON subjects.id = subject
                WHERE room = rooms.id
            ),
            'lessons', CASE WHEN limited THEN (
                SELECT coalesce(json_agg(json_build_object('weekday', weekday, 'period', period)
                                         ORDER BY weekday, period), '[]')
                FROM room_lessons WHERE room = rooms.id
            ) END
        ) ORDER BY name COLLATE "de-x-icu", id), '[]')
        FROM rooms WHERE school = $1
    ),
    'teachers', (
        SELECT coalesce(json_agg(json_build_object(
            'id', id, 'name', name, 'short', short, 'colour', colour,
            'hours', (SELECT hours FROM teacher_terms WHERE teacher = teachers.id),
            'subjects', (
                SELECT coalesce(json_agg(subject ORDER BY subjects.name COLLATE "de-x-icu"), '[]')
                FROM teacher_subjects JOIN subjects ON subjects.id = subject
                WHERE teacher = teachers.id
            ),
            'absences', (
                SELECT coalesce(json_agg(json_build_object('weekday', weekday, 'period', period)
                                         ORDER BY weekday, period), '[]')
                FROM teacher_absences WHERE teacher = teachers.id
            )
        ) ORDER BY name COLLATE "de-x-icu", id), '[]')
        FROM teachers WHERE school = $1
    ),
    'term', (
        SELECT json_build_object(
            'starts', starts,
            'ends', ends,
            'periods', (
                SELECT coalesce(json_agg(period ORDER BY number, starts), '[]')
                FROM (
                    SELECT number, to_char(starts, 'HH24:MI') AS starts,
                           to_char(ends, 'HH24:MI') AS ends,
                           json_agg(weekday ORDER BY weekday) AS weekdays
                    FROM periods WHERE term = terms.id
                    GROUP BY number, periods.starts, periods.ends
                ) AS period
            )
        )
        FROM terms WHERE school = $1
    )
)::text
"#;

async fn data(
    Planning { school }: Planning,
    State(db): State<PgPool>,
) -> Result<impl IntoResponse, StatusCode> {
    let data: String = sqlx::query_scalar(DATA)
        .bind(school)
        .fetch_one(&db)
        .await
        .map_err(internal)?;
    Ok(([(CONTENT_TYPE, "application/json")], data))
}
