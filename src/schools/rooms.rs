//! The rooms of a school and the subjects they are made for.

use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{post, put},
};
use serde::Deserialize;
use sqlx::PgPool;

use super::{Planning, Schools, internal, name, refusal, removal};

pub(super) fn routes() -> Router<Schools> {
    Router::new()
        .route("/schools/{school}/rooms", post(add))
        .route("/schools/{school}/rooms/{room}", put(change).delete(remove))
}

#[derive(Deserialize)]
struct Room {
    name: String,
    /// How many classes can have a lesson in it at the same time.
    units_at_once: i16,
    /// Empty for an ordinary classroom.
    subjects: Vec<i64>,
}

#[derive(Deserialize)]
struct InPath {
    room: i64,
}

async fn add(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Json(room): Json<Room>,
) -> Result<StatusCode, StatusCode> {
    save(&db, school, None, room).await?;
    Ok(StatusCode::CREATED)
}

async fn change(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Path(InPath { room }): Path<InPath>,
    Json(new): Json<Room>,
) -> Result<StatusCode, StatusCode> {
    save(&db, school, Some(room), new).await?;
    Ok(StatusCode::NO_CONTENT)
}

async fn save(db: &PgPool, school: i64, room: Option<i64>, new: Room) -> Result<(), StatusCode> {
    let mut change = db.begin().await.map_err(internal)?;
    let room: i64 = sqlx::query_scalar(if room.is_none() {
        "INSERT INTO rooms (school, name, units_at_once)
         SELECT $1, $3, $4 WHERE $2::bigint IS NULL RETURNING id"
    } else {
        "UPDATE rooms SET name = $3, units_at_once = $4
         WHERE school = $1 AND id = $2 RETURNING id"
    })
    .bind(school)
    .bind(room)
    .bind(name(&new.name)?)
    .bind(new.units_at_once)
    .fetch_optional(&mut *change)
    .await
    .map_err(refusal)?
    .ok_or(StatusCode::NOT_FOUND)?;
    sqlx::query("DELETE FROM subject_rooms WHERE room = $1 AND subject <> ALL ($2)")
        .bind(room)
        .bind(&new.subjects)
        .execute(&mut *change)
        .await
        .map_err(internal)?;
    sqlx::query(
        "INSERT INTO subject_rooms (school, room, subject)
         SELECT $1, $2, unnest($3::bigint[]) ON CONFLICT DO NOTHING",
    )
    .bind(school)
    .bind(room)
    .bind(&new.subjects)
    .execute(&mut *change)
    .await
    .map_err(refusal)?;
    change.commit().await.map_err(internal)
}

async fn remove(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Path(InPath { room }): Path<InPath>,
) -> Result<StatusCode, StatusCode> {
    sqlx::query("DELETE FROM rooms WHERE school = $1 AND id = $2")
        .bind(school)
        .bind(room)
        .execute(&db)
        .await
        .map_err(removal)?;
    Ok(StatusCode::NO_CONTENT)
}
