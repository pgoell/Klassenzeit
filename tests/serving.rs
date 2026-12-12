use std::{fs, path::PathBuf};

use axum::{
    body::{Body, to_bytes},
    http::{Request, StatusCode},
};
use tower::ServiceExt;

async fn get(test: &str, path: &str) -> (StatusCode, String) {
    let web = PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join(test);
    fs::create_dir_all(web.join("assets")).unwrap();
    fs::write(web.join("index.html"), "the page").unwrap();
    fs::write(web.join("assets/main.js"), "the script").unwrap();

    let request = Request::get(path).body(Body::empty()).unwrap();
    let response = klassenzeit::app(&web).oneshot(request).await.unwrap();
    let status = response.status();
    let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
    (status, String::from_utf8(body.to_vec()).unwrap())
}

#[tokio::test]
async fn answers_the_health_route() {
    assert_eq!(
        get("health", "/api/health").await,
        (StatusCode::OK, "ok".into())
    );
}

#[tokio::test]
async fn serves_the_page_for_any_path_the_page_routes() {
    let page = (StatusCode::OK, "the page".to_owned());
    assert_eq!(get("root", "/").await, page);
    assert_eq!(get("route", "/some/route").await, page);
}

#[tokio::test]
async fn serves_assets_and_never_the_page_in_their_place() {
    assert_eq!(
        get("asset", "/assets/main.js").await,
        (StatusCode::OK, "the script".into())
    );
    assert_eq!(
        get("no-asset", "/assets/gone.js").await.0,
        StatusCode::NOT_FOUND
    );
    assert_eq!(get("no-api", "/api/gone").await.0, StatusCode::NOT_FOUND);
}
