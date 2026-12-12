//! Timetabler for schools

mod accounts;
mod schools;

use std::{error::Error, path::PathBuf};

use axum::{
    Router,
    http::{HeaderValue, StatusCode, header::CACHE_CONTROL},
    routing::get,
};
use sqlx::PgPool;
use tower_http::{
    services::{ServeDir, ServeFile},
    set_header::SetResponseHeaderLayer,
};

pub struct Config {
    /// The folder with the built frontend.
    pub web: PathBuf,
    pub database: PgPool,
    /// Where users reach the app, with no slash at the end. Links in mails start with it.
    pub url: String,
    /// The mail server, such as `smtp://user:password@host:587?tls=required`.
    pub smtp: String,
    /// The sender of every mail, such as `Klassenzeit <noreply@example.com>`.
    pub mail_from: String,
    /// The address of the account that creates schools and says who plans for them.
    pub admin: String,
}

/// Serves the API under `/api` and the built frontend everywhere else.
/// Browsers ask again before they use a stored copy, so after a deploy nobody gets an old
/// page whose scripts are gone.
///
/// Brings the tables up to date, but only once the settings have proved right. Starts on
/// newer tables too, as a failed deploy goes back to the version before it.
///
/// Any path that is no file gets `index.html`, because the page does its own routing.
///
/// # Errors
///
/// When a migration fails, or the mail settings or the admin's address do not parse.
pub async fn app(config: &Config) -> Result<Router, Box<dyn Error>> {
    let api = accounts::routes(config)?
        .merge(schools::routes(config)?)
        .route("/health", get(|| async { "ok" }))
        .fallback(|| async { StatusCode::NOT_FOUND });
    sqlx::migrate!()
        .set_ignore_missing(true)
        .run(&config.database)
        .await?;
    let index = ServeFile::new(config.web.join("index.html"));
    Ok(Router::new()
        .nest("/api", api)
        .nest_service("/assets", ServeDir::new(config.web.join("assets")))
        .fallback_service(ServeDir::new(&config.web).fallback(index))
        .layer(SetResponseHeaderLayer::if_not_present(
            CACHE_CONTROL,
            HeaderValue::from_static("no-cache"),
        )))
}
