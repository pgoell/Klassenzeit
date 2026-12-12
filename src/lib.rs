//! Timetabler for schools

use std::path::Path;

use axum::{Router, http::StatusCode, routing::get};
use tower_http::services::{ServeDir, ServeFile};

/// Serves the API under `/api` and the built frontend in `web` everywhere else.
///
/// Any path that is no file gets `index.html`, because the page does its own routing.
pub fn app(web: &Path) -> Router {
    let api = Router::new()
        .route("/health", get(|| async { "ok" }))
        .fallback(|| async { StatusCode::NOT_FOUND });
    Router::new()
        .nest("/api", api)
        .nest_service("/assets", ServeDir::new(web.join("assets")))
        .fallback_service(ServeDir::new(web).fallback(ServeFile::new(web.join("index.html"))))
}
