//! What planners say does not fit, in writing or as a recording. Only the admin reads it.

use axum::{
    Json, Router,
    extract::{DefaultBodyLimit, Path, State},
    http::StatusCode,
    routing::{delete, get, post},
};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use super::{Admin, Planning, Schools, internal};
use crate::accounts::Account;

/// Five minutes of speech at the 128 kbit/s that Safari records with, and some room.
const LARGEST: usize = 8 * 1024 * 1024;

pub(super) fn routes() -> Router<Schools> {
    Router::new()
        .route(
            "/schools/{school}/feedback",
            post(give).layer(DefaultBodyLimit::max(LARGEST)),
        )
        .route("/feedback", get(list))
        .route("/feedback/{feedback}", delete(remove))
        .route("/feedback/{feedback}/recording", get(recording))
}

#[derive(Deserialize)]
struct NewFeedback {
    /// The path of the page that was open.
    page: String,
    words: String,
    /// A `data:` URL with sound, as the browser that recorded it wrote it.
    recording: Option<String>,
}

impl NewFeedback {
    fn is_acceptable(&self) -> bool {
        let Self {
            page,
            words,
            recording,
        } = self;
        page.starts_with("/schools/")
            && page.len() <= 200
            && words.chars().count() <= 5000
            && !(words.is_empty() && recording.is_none())
            && recording
                .as_ref()
                .is_none_or(|sound| sound.starts_with("data:audio/"))
            && ![page, words]
                .into_iter()
                .chain(recording)
                .any(|text| text.contains('\0'))
    }
}

/// At most 30 a day from one account, as each can hold a few megabytes. Feedback of one
/// account waits for each other, so none is let through before the others are counted.
async fn give(
    account: Account,
    Planning { school }: Planning,
    State(db): State<PgPool>,
    Json(mut feedback): Json<NewFeedback>,
) -> Result<StatusCode, StatusCode> {
    feedback.words = feedback.words.trim().to_owned();
    if !feedback.is_acceptable() {
        return Err(StatusCode::UNPROCESSABLE_ENTITY);
    }
    let mut change = db.begin().await.map_err(internal)?;
    sqlx::query("SELECT FROM accounts WHERE id = $1 FOR UPDATE")
        .bind(account.id)
        .execute(&mut *change)
        .await
        .map_err(internal)?;
    let given = sqlx::query(
        "INSERT INTO feedback (school, account, page, words, recording)
         SELECT id, $2, $3, $4, $5 FROM schools
         WHERE id = $1 AND (
             SELECT count(*) FROM feedback
             WHERE account = $2 AND sent > now() - interval '1 day'
         ) < 30",
    )
    .bind(school)
    .bind(account.id)
    .bind(feedback.page)
    .bind(feedback.words)
    .bind(feedback.recording)
    .execute(&mut *change)
    .await
    .map_err(internal)?
    .rows_affected();
    change.commit().await.map_err(internal)?;
    if given == 0 {
        return Err(StatusCode::TOO_MANY_REQUESTS);
    }
    Ok(StatusCode::CREATED)
}

#[derive(Serialize, sqlx::FromRow)]
struct Feedback {
    id: i64,
    school: String,
    email: String,
    page: String,
    words: String,
    recorded: bool,
    /// In seconds since 1970.
    sent: i64,
}

async fn list(_: Admin, State(db): State<PgPool>) -> Result<Json<Vec<Feedback>>, StatusCode> {
    sqlx::query_as(
        "SELECT feedback.id, schools.name AS school, email, page, words,
                recording IS NOT NULL AS recorded, extract(epoch FROM sent)::bigint AS sent
         FROM feedback
         JOIN schools ON schools.id = school
         JOIN accounts ON accounts.id = account
         ORDER BY feedback.id DESC",
    )
    .fetch_all(&db)
    .await
    .map(Json)
    .map_err(internal)
}

async fn recording(
    _: Admin,
    State(db): State<PgPool>,
    Path(feedback): Path<i64>,
) -> Result<Json<String>, StatusCode> {
    sqlx::query_scalar("SELECT recording FROM feedback WHERE id = $1 AND recording IS NOT NULL")
        .bind(feedback)
        .fetch_optional(&db)
        .await
        .map_err(internal)?
        .map(Json)
        .ok_or(StatusCode::NOT_FOUND)
}

async fn remove(
    _: Admin,
    State(db): State<PgPool>,
    Path(feedback): Path<i64>,
) -> Result<StatusCode, StatusCode> {
    sqlx::query("DELETE FROM feedback WHERE id = $1")
        .bind(feedback)
        .execute(&db)
        .await
        .map_err(internal)?;
    Ok(StatusCode::NO_CONTENT)
}
