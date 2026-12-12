use crate::schools::{ADA, BOB, added, data, schools, send, world};
use axum::http::{Method, StatusCode};
use serde_json::{Value, json};
use sqlx::PgPool;

fn room(name: &str, units_at_once: i16, subjects: &[i64]) -> Value {
    json!({ "name": name, "units_at_once": units_at_once, "subjects": subjects })
}

#[sqlx::test]
async fn planners_keep_the_rooms_of_a_school(db: PgPool) {
    let world = world(db).await;
    let [linden, berg] = schools(&world).await;
    let sport = added(&world, &linden, "subjects", json!({ "name": "Sport" })).await;
    let foreign = added(&world, &berg, "subjects", json!({ "name": "Sport" })).await;
    added(&world, &linden, "rooms", room("204", 1, &[])).await;
    let hall = added(&world, &linden, "rooms", room("Turnhalle", 3, &[sport])).await;
    let path = format!("{linden}/rooms/{hall}");
    assert_eq!(
        data(&world, &linden).await["rooms"][1],
        json!({ "id": hall, "name": "Turnhalle", "units_at_once": 3, "subjects": [sport] })
    );

    for (body, refusal) in [
        (room("204", 1, &[]), StatusCode::CONFLICT),
        (room("Halle", 0, &[]), StatusCode::UNPROCESSABLE_ENTITY),
        (room(" ", 1, &[]), StatusCode::UNPROCESSABLE_ENTITY),
        (room("Halle", 1, &[foreign]), StatusCode::NOT_FOUND),
    ] {
        let answer = send(&world, ADA, Method::PUT, &path, body.clone()).await;
        assert_eq!(answer.status, refusal, "{body}");
    }
    let through_his_own = path.replace(&linden, &berg);
    for path in [&path, &through_his_own] {
        let answer = send(&world, BOB, Method::PUT, path, room("Bob", 1, &[])).await;
        assert_eq!(answer.status, StatusCode::NOT_FOUND, "{path}");
        send(&world, BOB, Method::DELETE, path, Value::Null).await;
    }
    assert_eq!(data(&world, &linden).await["rooms"][1]["name"], "Turnhalle");

    let changed = send(&world, ADA, Method::PUT, &path, room("Halle", 2, &[])).await;
    assert_eq!(changed.status, StatusCode::NO_CONTENT);
    assert_eq!(
        data(&world, &linden).await["rooms"][1],
        json!({ "id": hall, "name": "Halle", "units_at_once": 2, "subjects": [] })
    );
    let removed = send(&world, ADA, Method::DELETE, &path, Value::Null).await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    assert_eq!(
        data(&world, &linden).await["rooms"]
            .as_array()
            .unwrap()
            .len(),
        1
    );
}
