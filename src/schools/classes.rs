//! The classes of a half-year, and the Stundentafeln that say how many hours of each subject
//! they have. A Stundentafel is for one track, such as Grundschule, and one or more grades.
//!
//! What they refer to is checked when a change is committed. So a school goes in one step,
//! and its classes do not hold on to its rooms meanwhile.

use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{post, put},
};
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, types};

use super::{Planning, Schools, internal, name, refusal, removal};

pub(super) fn routes() -> Router<Schools> {
    Router::new()
        .route("/schools/{school}/curricula", post(add_curriculum))
        .route(
            "/schools/{school}/curricula/{id}",
            put(change_curriculum).delete(remove_curriculum),
        )
        .route("/schools/{school}/classes", post(add_class))
        .route(
            "/schools/{school}/classes/{id}",
            put(change_class).delete(remove_class),
        )
}

#[derive(Deserialize)]
struct InPath {
    id: i64,
}

#[derive(Deserialize)]
struct Curriculum {
    /// A new name makes a new track.
    track: String,
    first_grade: i16,
    last_grade: i16,
    subjects: Vec<SubjectHours>,
}

#[derive(Deserialize, Serialize)]
struct SubjectHours {
    subject: i64,
    /// Per week.
    hours: f64,
}

async fn add_curriculum(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Json(curriculum): Json<Curriculum>,
) -> Result<StatusCode, StatusCode> {
    save_curriculum(&db, school, None, curriculum).await?;
    Ok(StatusCode::CREATED)
}

async fn change_curriculum(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Path(InPath { id }): Path<InPath>,
    Json(new): Json<Curriculum>,
) -> Result<StatusCode, StatusCode> {
    save_curriculum(&db, school, Some(id), new).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Answers 404 also when the school has no half-year yet.
async fn save_curriculum(
    db: &PgPool,
    school: i64,
    id: Option<i64>,
    new: Curriculum,
) -> Result<(), StatusCode> {
    let mut change = db.begin().await.map_err(internal)?;
    let track: i64 = sqlx::query_scalar(
        "INSERT INTO tracks (school, name) VALUES ($1, $2)
         ON CONFLICT (school, name) DO UPDATE SET name = excluded.name RETURNING id",
    )
    .bind(school)
    .bind(name(&new.track)?)
    .fetch_one(&mut *change)
    .await
    .map_err(refusal)?;
    let id: i64 = sqlx::query_scalar(if id.is_none() {
        "INSERT INTO curricula (school, term, track, first_grade, last_grade)
         SELECT $1, id, $3, $4, $5 FROM terms WHERE school = $1 AND $2::bigint IS NULL
         RETURNING id"
    } else {
        "UPDATE curricula SET track = $3, first_grade = $4, last_grade = $5
         WHERE school = $1 AND id = $2 RETURNING id"
    })
    .bind(school)
    .bind(id)
    .bind(track)
    .bind(new.first_grade)
    .bind(new.last_grade)
    .fetch_optional(&mut *change)
    .await
    .map_err(refusal)?
    .ok_or(StatusCode::NOT_FOUND)?;
    sqlx::query("DELETE FROM curriculum_subjects WHERE curriculum = $1")
        .bind(id)
        .execute(&mut *change)
        .await
        .map_err(internal)?;
    sqlx::query(
        "INSERT INTO curriculum_subjects (school, curriculum, subject, hours)
         SELECT $1, $2, subject, hours
         FROM jsonb_to_recordset($3) AS one (subject bigint, hours numeric)",
    )
    .bind(school)
    .bind(id)
    .bind(types::Json(new.subjects))
    .execute(&mut *change)
    .await
    .map_err(refusal)?;
    forget_unused_tracks(&mut change, school).await?;
    change.commit().await.map_err(refusal)
}

/// Nobody sees a track but through its Stundentafeln.
async fn forget_unused_tracks(
    change: &mut sqlx::PgConnection,
    school: i64,
) -> Result<(), StatusCode> {
    sqlx::query(
        "DELETE FROM tracks WHERE school = $1
             AND NOT EXISTS (SELECT FROM curricula WHERE track = tracks.id)",
    )
    .bind(school)
    .execute(change)
    .await
    .map_err(internal)?;
    Ok(())
}

async fn remove_curriculum(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Path(InPath { id }): Path<InPath>,
) -> Result<StatusCode, StatusCode> {
    let mut change = db.begin().await.map_err(internal)?;
    sqlx::query("DELETE FROM curricula WHERE school = $1 AND id = $2")
        .bind(school)
        .bind(id)
        .execute(&mut *change)
        .await
        .map_err(internal)?;
    forget_unused_tracks(&mut change, school).await?;
    change.commit().await.map_err(removal)?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
struct Class {
    name: String,
    curriculum: i64,
    /// Where most of its lessons are.
    room: Option<i64>,
    /// Its Klassenlehrkräfte.
    teachers: Vec<i64>,
    /// Weekly hours that differ from the Stundentafel; 0 drops a subject for this class.
    #[serde(default)]
    subjects: Vec<SubjectHours>,
}

async fn add_class(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Json(class): Json<Class>,
) -> Result<StatusCode, StatusCode> {
    save_class(&db, school, None, class).await?;
    Ok(StatusCode::CREATED)
}

async fn change_class(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Path(InPath { id }): Path<InPath>,
    Json(new): Json<Class>,
) -> Result<StatusCode, StatusCode> {
    save_class(&db, school, Some(id), new).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn save_class(
    db: &PgPool,
    school: i64,
    id: Option<i64>,
    new: Class,
) -> Result<(), StatusCode> {
    let mut change = db.begin().await.map_err(internal)?;
    let (id, term): (i64, i64) = sqlx::query_as(if id.is_none() {
        "INSERT INTO classes (school, term, name, curriculum, room)
         SELECT $1, id, $3, $4, $5 FROM terms WHERE school = $1 AND $2::bigint IS NULL
         RETURNING id, term"
    } else {
        "UPDATE classes SET name = $3, curriculum = $4, room = $5
         WHERE school = $1 AND id = $2 RETURNING id, term"
    })
    .bind(school)
    .bind(id)
    .bind(name(&new.name)?)
    .bind(new.curriculum)
    .bind(new.room)
    .fetch_optional(&mut *change)
    .await
    .map_err(refusal)?
    .ok_or(StatusCode::NOT_FOUND)?;
    sqlx::query("DELETE FROM class_teachers WHERE class = $1 AND teacher <> ALL ($2)")
        .bind(id)
        .bind(&new.teachers)
        .execute(&mut *change)
        .await
        .map_err(internal)?;
    sqlx::query(
        "INSERT INTO class_teachers (term, class, teacher)
         SELECT $1, $2, unnest($3::bigint[]) ON CONFLICT DO NOTHING",
    )
    .bind(term)
    .bind(id)
    .bind(&new.teachers)
    .execute(&mut *change)
    .await
    .map_err(refusal)?;
    sqlx::query("DELETE FROM class_subjects WHERE class = $1")
        .bind(id)
        .execute(&mut *change)
        .await
        .map_err(internal)?;
    sqlx::query(
        "INSERT INTO class_subjects (school, class, subject, hours)
         SELECT $1, $2, subject, hours
         FROM jsonb_to_recordset($3) AS one (subject bigint, hours numeric)",
    )
    .bind(school)
    .bind(id)
    .bind(types::Json(new.subjects))
    .execute(&mut *change)
    .await
    .map_err(refusal)?;
    change.commit().await.map_err(refusal)
}

async fn remove_class(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Path(InPath { id }): Path<InPath>,
) -> Result<StatusCode, StatusCode> {
    sqlx::query("DELETE FROM classes WHERE school = $1 AND id = $2")
        .bind(school)
        .bind(id)
        .execute(&db)
        .await
        .map_err(removal)?;
    Ok(StatusCode::NO_CONTENT)
}
