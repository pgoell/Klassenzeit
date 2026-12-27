//! Schools, and the accounts that plan for them.
//!
//! One account is the admin's, by its address in the settings. Only the admin creates
//! schools and says who plans for them. Planners see their own schools.

mod classes;
mod data;
mod feedback;
mod rooms;
mod subjects;
mod teachers;
mod times;

use std::error::Error;

use axum::{
    Json, Router,
    extract::{FromRef, FromRequestParts, Path, State},
    http::{StatusCode, request::Parts},
    response::{IntoResponse, Response},
    routing::{delete, get, post, put},
};
use serde::{Deserialize, Serialize};
use sqlx::{PgPool, types};

use crate::{
    Config,
    accounts::{self, Account},
};

#[derive(Clone)]
struct Schools {
    db: PgPool,
    admin: String,
}

impl FromRef<Schools> for PgPool {
    fn from_ref(schools: &Schools) -> Self {
        schools.db.clone()
    }
}

pub fn routes(config: &Config) -> Result<Router, Box<dyn Error>> {
    let admin = accounts::address(&config.admin).ok_or("the admin's address is no address")?;
    Ok(Router::new()
        .route("/schools", get(list).post(create))
        .route("/schools/{school}", put(change).delete(remove))
        .route("/schools/{school}/colours", put(set_colours))
        .route("/schools/{school}/planners", post(add_planner))
        .route(
            "/schools/{school}/planners/{account}",
            delete(remove_planner),
        )
        .merge(classes::routes())
        .merge(data::routes())
        .merge(feedback::routes())
        .merge(rooms::routes())
        .merge(subjects::routes())
        .merge(teachers::routes())
        .merge(times::routes())
        .with_state(Schools {
            db: config.database.clone(),
            admin,
        }))
}

/// Proof that the admin is asking. A handler that takes it answers nobody else.
struct Admin;

impl FromRequestParts<Schools> for Admin {
    type Rejection = Response;

    async fn from_request_parts(parts: &mut Parts, schools: &Schools) -> Result<Self, Response> {
        let account = Account::from_request_parts(parts, schools).await?;
        if account.email == schools.admin {
            Ok(Self)
        } else {
            Err(StatusCode::FORBIDDEN.into_response())
        }
    }
}

/// Proof that the account plans for the school in the path, or is the admin. Everyone else
/// gets the same answer as for a school that does not exist.
#[derive(Deserialize)]
struct Planning {
    school: i64,
}

impl FromRequestParts<Schools> for Planning {
    type Rejection = Response;

    async fn from_request_parts(parts: &mut Parts, schools: &Schools) -> Result<Self, Response> {
        let account = Account::from_request_parts(parts, schools).await?;
        let Path(planning) = Path::<Self>::from_request_parts(parts, schools)
            .await
            .map_err(IntoResponse::into_response)?;
        let may_plan = sqlx::query_scalar(
            "SELECT EXISTS (
                 SELECT FROM schools LEFT JOIN members ON school = id AND account = $2
                 WHERE id = $1 AND ($3 OR account IS NOT NULL)
             )",
        )
        .bind(planning.school)
        .bind(account.id)
        .bind(account.email == schools.admin)
        .fetch_one(&schools.db)
        .await
        .map_err(|error| internal(error).into_response())?;
        if may_plan {
            Ok(planning)
        } else {
            Err(StatusCode::NOT_FOUND.into_response())
        }
    }
}

/// A name as it is stored, if it can be one.
fn name(typed: &str) -> Result<&str, StatusCode> {
    let name = typed.trim();
    if name.is_empty() || name.chars().count() > 200 || name.contains(char::is_control) {
        return Err(StatusCode::UNPROCESSABLE_ENTITY);
    }
    Ok(name)
}

fn internal(error: sqlx::Error) -> StatusCode {
    eprintln!("schools: {error}");
    StatusCode::INTERNAL_SERVER_ERROR
}

/// What the tables refuse: a name that is taken, a row that another one names but that is
/// gone, or a value that cannot be, such as a 25th hour. The classes 21 and 22 of the errors
/// are about such values: <https://www.postgresql.org/docs/17/errcodes-appendix.html>.
fn refusal(error: sqlx::Error) -> StatusCode {
    let Some(refused) = error.as_database_error() else {
        return internal(error);
    };
    if refused.is_unique_violation() {
        StatusCode::CONFLICT
    } else if refused.is_foreign_key_violation() {
        StatusCode::NOT_FOUND
    } else if refused.is_check_violation()
        || refused
            .code()
            .is_some_and(|code| code.starts_with("21") || code.starts_with("22"))
    {
        StatusCode::UNPROCESSABLE_ENTITY
    } else {
        internal(error)
    }
}

/// Why a row stays: another one still needs it, such as a class its room.
fn removal(error: sqlx::Error) -> StatusCode {
    match error.as_database_error() {
        Some(refused) if refused.is_foreign_key_violation() => StatusCode::CONFLICT,
        _ => internal(error),
    }
}

/// The German states, by the codes of ISO 3166-2.
#[derive(Deserialize, Serialize, sqlx::Type)]
#[sqlx(type_name = "text")]
enum FederalState {
    BW,
    BY,
    BE,
    BB,
    HB,
    HH,
    HE,
    MV,
    NI,
    NW,
    RP,
    SL,
    SN,
    ST,
    SH,
    TH,
}

#[derive(Deserialize, Serialize)]
struct Planner {
    id: i64,
    email: String,
}

#[derive(Serialize, sqlx::FromRow)]
struct School {
    id: i64,
    name: String,
    state: FederalState,
    /// Empty for planners: only the admin sees addresses.
    planners: types::Json<Vec<Planner>>,
}

#[derive(Serialize)]
struct Overview {
    /// Whose answer this is. Another tab may have logged someone else in.
    email: String,
    admin: bool,
    schools: Vec<School>,
}

async fn list(
    State(Schools { db, admin }): State<Schools>,
    account: Account,
) -> Result<Json<Overview>, StatusCode> {
    let admin = account.email == admin;
    let schools = sqlx::query_as(
        "SELECT schools.id, name, state,
                coalesce(
                    json_agg(json_build_object('id', accounts.id, 'email', email) ORDER BY email)
                        FILTER (WHERE $1 AND accounts.id IS NOT NULL),
                    '[]'
                ) AS planners
         FROM schools
         LEFT JOIN members ON school = schools.id
         LEFT JOIN accounts ON accounts.id = account
         WHERE $1 OR account = $2
         GROUP BY schools.id
         ORDER BY name, schools.id",
    )
    .bind(admin)
    .bind(account.id)
    .fetch_all(&db)
    .await
    .map_err(internal)?;
    Ok(Json(Overview {
        email: account.email,
        admin,
        schools,
    }))
}

#[derive(Deserialize)]
struct NewSchool {
    name: String,
    state: FederalState,
}

async fn create(
    _: Admin,
    State(Schools { db, .. }): State<Schools>,
    Json(school): Json<NewSchool>,
) -> Result<StatusCode, StatusCode> {
    sqlx::query("INSERT INTO schools (name, state) VALUES ($1, $2)")
        .bind(name(&school.name)?)
        .bind(school.state)
        .execute(&db)
        .await
        .map_err(internal)?;
    Ok(StatusCode::CREATED)
}

async fn change(
    _: Admin,
    State(Schools { db, .. }): State<Schools>,
    Path(id): Path<i64>,
    Json(school): Json<NewSchool>,
) -> Result<StatusCode, StatusCode> {
    let changed = sqlx::query("UPDATE schools SET name = $2, state = $3 WHERE id = $1")
        .bind(id)
        .bind(name(&school.name)?)
        .bind(school.state)
        .execute(&db)
        .await
        .map_err(internal)?
        .rows_affected();
    if changed == 0 {
        return Err(StatusCode::NOT_FOUND);
    }
    Ok(StatusCode::NO_CONTENT)
}

/// Everything below the school goes with it. The accounts of its planners stay.
async fn remove(
    _: Admin,
    State(Schools { db, .. }): State<Schools>,
    Path(id): Path<i64>,
) -> Result<StatusCode, StatusCode> {
    sqlx::query("DELETE FROM schools WHERE id = $1")
        .bind(id)
        .execute(&db)
        .await
        .map_err(internal)?;
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
#[serde(rename_all = "lowercase")]
enum ColourBy {
    Subjects,
    Teachers,
}

impl ColourBy {
    fn as_str(&self) -> &'static str {
        match self {
            Self::Subjects => "subjects",
            Self::Teachers => "teachers",
        }
    }
}

#[derive(Deserialize)]
struct Colours {
    colour_by: ColourBy,
}

async fn set_colours(
    Planning { school }: Planning,
    State(Schools { db, .. }): State<Schools>,
    Json(colours): Json<Colours>,
) -> Result<StatusCode, StatusCode> {
    let changed = sqlx::query("UPDATE schools SET colour_by = $2 WHERE id = $1")
        .bind(school)
        .bind(colours.colour_by.as_str())
        .execute(&db)
        .await
        .map_err(internal)?
        .rows_affected();
    if changed == 0 {
        return Err(StatusCode::NOT_FOUND);
    }
    Ok(StatusCode::NO_CONTENT)
}

#[derive(Deserialize)]
struct NewPlanner {
    email: String,
}

/// Answers 404 when there is no such school, or no account with the address. Only the
/// admin learns that. The update that changes nothing makes a planner who is already
/// there count as a row too.
async fn add_planner(
    _: Admin,
    State(Schools { db, .. }): State<Schools>,
    Path(school): Path<i64>,
    Json(planner): Json<NewPlanner>,
) -> Result<StatusCode, StatusCode> {
    let email = accounts::address(&planner.email).ok_or(StatusCode::UNPROCESSABLE_ENTITY)?;
    let added = sqlx::query(
        "INSERT INTO members (school, account)
         SELECT schools.id, accounts.id FROM schools, accounts
         WHERE schools.id = $1 AND email = $2
         ON CONFLICT (school, account) DO UPDATE SET account = excluded.account",
    )
    .bind(school)
    .bind(email)
    .execute(&db)
    .await
    .map_err(internal)?
    .rows_affected();
    if added == 0 {
        return Err(StatusCode::NOT_FOUND);
    }
    Ok(StatusCode::NO_CONTENT)
}

async fn remove_planner(
    _: Admin,
    State(Schools { db, .. }): State<Schools>,
    Path((school, account)): Path<(i64, i64)>,
) -> Result<StatusCode, StatusCode> {
    sqlx::query("DELETE FROM members WHERE school = $1 AND account = $2")
        .bind(school)
        .bind(account)
        .execute(&db)
        .await
        .map_err(internal)?;
    Ok(StatusCode::NO_CONTENT)
}
