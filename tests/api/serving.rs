use crate::support::World;
use axum::http::{Method, StatusCode};
use serde_json::Value;
use sqlx::PgPool;

async fn get(world: &World, path: &str) -> (StatusCode, String) {
    let answer = world.send(Method::GET, path, Value::Null, &[]).await;
    (answer.status, answer.body)
}

#[sqlx::test]
async fn serves_the_api_the_page_and_its_assets(db: PgPool) {
    let web = std::path::Path::new(env!("CARGO_TARGET_TMPDIR"));
    std::fs::create_dir_all(web.join("assets")).unwrap();
    std::fs::write(web.join("index.html"), "the page").unwrap();
    std::fs::write(web.join("assets/main.js"), "the script").unwrap();
    let world = World::new(db).await;

    assert_eq!(
        get(&world, "/api/health").await,
        (StatusCode::OK, "ok".into())
    );
    assert_eq!(get(&world, "/api/gone").await.0, StatusCode::NOT_FOUND);
    assert_eq!(get(&world, "/").await, (StatusCode::OK, "the page".into()));
    assert_eq!(
        get(&world, "/password").await,
        (StatusCode::OK, "the page".into())
    );
    assert_eq!(
        get(&world, "/assets/main.js").await,
        (StatusCode::OK, "the script".into())
    );
    assert_eq!(
        get(&world, "/assets/gone.js").await.0,
        StatusCode::NOT_FOUND
    );
}

#[sqlx::test]
async fn a_version_starts_on_tables_that_a_newer_one_changed(db: PgPool) {
    World::new(db.clone()).await;
    sqlx::query(
        "INSERT INTO _sqlx_migrations (version, description, success, checksum, execution_time)
         VALUES (9999, 'from a newer version', true, '', 0)",
    )
    .execute(&db)
    .await
    .unwrap();

    let world = World::new(db).await;
    let health = world
        .send(Method::GET, "/api/health", Value::Null, &[])
        .await;
    assert_eq!(health.body, "ok");
}
