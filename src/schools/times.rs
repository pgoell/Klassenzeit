//! The half-year that is planned, and the times of its lessons.

use axum::{Json, Router, extract::State, http::StatusCode, routing::put};
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, types};

use super::{Planning, Schools, internal, refusal};

pub(super) fn routes() -> Router<Schools> {
    Router::new().route("/schools/{school}/term", put(set))
}

#[derive(Deserialize)]
struct Term {
    /// Dates as `2026-08-01`.
    starts: String,
    ends: String,
    periods: Vec<Period>,
}

#[derive(Deserialize, Serialize)]
struct Period {
    number: i16,
    /// Times as `08:00`.
    starts: String,
    ends: String,
    /// From 1 for Monday to 6 for Saturday.
    weekdays: Vec<i16>,
}

/// Keeps the rows of lessons that stay, because what people enter later hangs on them.
async fn set(
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Json(new): Json<Term>,
) -> Result<StatusCode, StatusCode> {
    let mut change = db.begin().await.map_err(internal)?;
    let term: i64 = sqlx::query_scalar(
        "INSERT INTO terms (school, starts, ends) VALUES ($1, $2::text::date, $3::text::date)
         ON CONFLICT (school) DO UPDATE SET starts = excluded.starts, ends = excluded.ends
         RETURNING id",
    )
    .bind(school)
    .bind(new.starts)
    .bind(new.ends)
    .fetch_one(&mut *change)
    .await
    .map_err(refusal)?;
    sqlx::query(
        "WITH new AS (
             SELECT weekday::smallint, number, starts, ends
             FROM jsonb_to_recordset($2)
                 AS one (number smallint, starts time, ends time, weekdays jsonb),
                 jsonb_array_elements_text(weekdays) AS weekday
         ), gone AS (
             DELETE FROM periods WHERE term = $1
                 AND (weekday, number) NOT IN (SELECT weekday, number FROM new)
         )
         INSERT INTO periods (term, weekday, number, starts, ends)
         SELECT $1, weekday, number, starts, ends FROM new
         ON CONFLICT (term, weekday, number)
             DO UPDATE SET starts = excluded.starts, ends = excluded.ends",
    )
    .bind(term)
    .bind(types::Json(new.periods))
    .execute(&mut *change)
    .await
    .map_err(refusal)?;
    let overlap: bool = sqlx::query_scalar(
        "SELECT EXISTS (
             SELECT FROM periods AS early JOIN periods AS late USING (term, weekday)
             WHERE term = $1 AND early.number < late.number AND early.ends > late.starts
         )",
    )
    .bind(term)
    .fetch_one(&mut *change)
    .await
    .map_err(internal)?;
    if overlap {
        return Err(StatusCode::UNPROCESSABLE_ENTITY);
    }
    change.commit().await.map_err(internal)?;
    Ok(StatusCode::NO_CONTENT)
}
