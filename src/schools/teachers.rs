//! The teachers of a school: what they teach, how many hours, and when they are away.
//! Neither a low number of hours nor an absence has a reason here, as it could be a
//! disability.

use axum::{
    Json, Router,
    extract::{Path, State},
    http::StatusCode,
    routing::{post, put},
};
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, types};

use super::{Planning, Schools, internal, name, refusal};

pub(super) fn routes() -> Router<Schools> {
    Router::new()
        .route("/schools/{school}/teachers", post(add))
        .route(
            "/schools/{school}/teachers/{teacher}",
            put(change).delete(remove),
        )
}

#[derive(Deserialize)]
struct Teacher {
    name: String,
    /// The letters that stand for the teacher in a plan.
    short: String,
    /// Hex colour such as `#fce7b2`, or none.
    #[serde(default)]
    colour: Option<String>,
    /// Per week, in the half-year that is planned.
    hours: f64,
    subjects: Vec<i64>,
    absences: Vec<Absence>,
}

#[derive(Deserialize, Serialize)]
struct Absence {
    weekday: i16,
    period: i16,
}

#[derive(Deserialize)]
struct InPath {
    teacher: i64,
}

async fn add(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Json(teacher): Json<Teacher>,
) -> Result<StatusCode, StatusCode> {
    save(&db, school, None, teacher).await?;
    Ok(StatusCode::CREATED)
}

async fn change(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Path(InPath { teacher }): Path<InPath>,
    Json(new): Json<Teacher>,
) -> Result<StatusCode, StatusCode> {
    save(&db, school, Some(teacher), new).await?;
    Ok(StatusCode::NO_CONTENT)
}

/// Answers 404 also when the school has no half-year yet, as the hours belong to one.
async fn save(
    db: &PgPool,
    school: i64,
    teacher: Option<i64>,
    new: Teacher,
) -> Result<(), StatusCode> {
    let mut change = db.begin().await.map_err(internal)?;
    let colour = new.colour.map(|hex| hex.trim().to_ascii_lowercase());
    let teacher: i64 = sqlx::query_scalar(if teacher.is_none() {
        "INSERT INTO teachers (school, name, short, colour)
         SELECT $1, $3, $4, $5 WHERE $2::bigint IS NULL RETURNING id"
    } else {
        "UPDATE teachers SET name = $3, short = $4, colour = $5
         WHERE school = $1 AND id = $2 RETURNING id"
    })
    .bind(school)
    .bind(teacher)
    .bind(name(&new.name)?)
    .bind(name(&new.short)?)
    .bind(colour)
    .fetch_optional(&mut *change)
    .await
    .map_err(refusal)?
    .ok_or(StatusCode::NOT_FOUND)?;
    sqlx::query("DELETE FROM teacher_subjects WHERE teacher = $1 AND subject <> ALL ($2)")
        .bind(teacher)
        .bind(&new.subjects)
        .execute(&mut *change)
        .await
        .map_err(internal)?;
    sqlx::query(
        "INSERT INTO teacher_subjects (school, teacher, subject)
         SELECT $1, $2, unnest($3::bigint[]) ON CONFLICT DO NOTHING",
    )
    .bind(school)
    .bind(teacher)
    .bind(&new.subjects)
    .execute(&mut *change)
    .await
    .map_err(refusal)?;
    let term: i64 = sqlx::query_scalar(
        "INSERT INTO teacher_terms (school, term, teacher, hours)
         SELECT $1, id, $2, $3::float8::numeric FROM terms WHERE school = $1
         ON CONFLICT (term, teacher) DO UPDATE SET hours = excluded.hours
         RETURNING term",
    )
    .bind(school)
    .bind(teacher)
    .bind(new.hours)
    .fetch_optional(&mut *change)
    .await
    .map_err(refusal)?
    .ok_or(StatusCode::NOT_FOUND)?;
    sqlx::query("DELETE FROM teacher_absences WHERE term = $1 AND teacher = $2")
        .bind(term)
        .bind(teacher)
        .execute(&mut *change)
        .await
        .map_err(internal)?;
    sqlx::query(
        "INSERT INTO teacher_absences (term, teacher, weekday, period)
         SELECT DISTINCT $1, $2, weekday, period
         FROM jsonb_to_recordset($3) AS one (weekday smallint, period smallint)",
    )
    .bind(term)
    .bind(teacher)
    .bind(types::Json(new.absences))
    .execute(&mut *change)
    .await
    .map_err(refusal)?;
    change.commit().await.map_err(internal)
}

async fn remove(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Path(InPath { teacher }): Path<InPath>,
) -> Result<StatusCode, StatusCode> {
    sqlx::query("DELETE FROM teachers WHERE school = $1 AND id = $2")
        .bind(school)
        .bind(teacher)
        .execute(&db)
        .await
        .map_err(refusal)?;
    Ok(StatusCode::NO_CONTENT)
}
