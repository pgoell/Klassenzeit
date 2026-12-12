//! The subjects of a school, kept by the people who plan for it.

use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{get, put},
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::{Planning, Schools, internal, name};

pub(super) fn routes() -> Router<Schools> {
    Router::new()
        .route("/schools/{school}/subjects", get(list).post(add))
        .route(
            "/schools/{school}/subjects/{subject}",
            put(rename).delete(remove),
        )
}

#[derive(Serialize, sqlx::FromRow)]
struct Subject {
    id: i64,
    name: String,
}

#[derive(Deserialize)]
struct NewSubject {
    name: String,
}

#[derive(Deserialize)]
struct InPath {
    subject: i64,
}

/// A school has each name once, and may be gone since the account was checked.
fn refusal(error: sqlx::Error) -> StatusCode {
    match error.as_database_error() {
        Some(refused) if refused.is_unique_violation() => StatusCode::CONFLICT,
        Some(refused) if refused.is_foreign_key_violation() => StatusCode::NOT_FOUND,
        _ => internal(error),
    }
}

/// In the order of a German dictionary, whatever the order of the database is.
async fn list(
    Planning { school }: Planning,
    State(db): State<PgPool>,
) -> Result<Json<Vec<Subject>>, StatusCode> {
    sqlx::query_as(
        r#"SELECT id, name FROM subjects WHERE school = $1 ORDER BY name COLLATE "de-x-icu", id"#,
    )
    .bind(school)
    .fetch_all(&db)
    .await
    .map(Json)
    .map_err(internal)
}

async fn add(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Json(subject): Json<NewSubject>,
) -> Result<StatusCode, StatusCode> {
    sqlx::query("INSERT INTO subjects (school, name) VALUES ($1, $2)")
        .bind(school)
        .bind(name(&subject.name)?)
        .execute(&db)
        .await
        .map_err(refusal)?;
    Ok(StatusCode::CREATED)
}

async fn rename(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Path(InPath { subject }): Path<InPath>,
    Json(new): Json<NewSubject>,
) -> Result<StatusCode, StatusCode> {
    let renamed = sqlx::query("UPDATE subjects SET name = $3 WHERE school = $1 AND id = $2")
        .bind(school)
        .bind(subject)
        .bind(name(&new.name)?)
        .execute(&db)
        .await
        .map_err(refusal)?
        .rows_affected();
    if renamed == 0 {
        return Err(StatusCode::NOT_FOUND);
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn remove(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Path(InPath { subject }): Path<InPath>,
) -> Result<StatusCode, StatusCode> {
    sqlx::query("DELETE FROM subjects WHERE school = $1 AND id = $2")
        .bind(school)
        .bind(subject)
        .execute(&db)
        .await
        .map_err(internal)?;
    Ok(StatusCode::NO_CONTENT)
}
