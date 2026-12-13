use crate::schools::{ADA, BOB, added, data, schools, send, set_times, world};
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
        json!({ "id": hall, "name": "Turnhalle", "units_at_once": 3, "subjects": [sport], "lessons": null })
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
        json!({ "id": hall, "name": "Halle", "units_at_once": 2, "subjects": [], "lessons": null })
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

#[sqlx::test]
async fn a_room_can_be_free_in_some_lessons_only(db: PgPool) {
    let world = world(db).await;
    let [linden, _] = schools(&world).await;
    let pool = |lessons: Value| {
        let mut body = room("Schwimmbad", 1, &[]);
        body["lessons"] = lessons;
        body
    };
    let lesson = |weekday: i16, period: i16| json!({ "weekday": weekday, "period": period });
    let rooms = format!("{linden}/rooms");
    let early = send(&world, ADA, Method::POST, &rooms, pool(json!([]))).await;
    assert_eq!(
        early.status,
        StatusCode::NOT_FOUND,
        "lessons without a term"
    );

    set_times(&world, &linden).await;
    let both = json!([lesson(1, 1), lesson(2, 2)]);
    let id = added(&world, &linden, "rooms", pool(both.clone())).await;
    assert_eq!(data(&world, &linden).await["rooms"][0]["lessons"], both);

    let path = format!("{rooms}/{id}");
    let unknown = send(&world, ADA, Method::PUT, &path, pool(json!([lesson(3, 1)]))).await;
    assert_eq!(unknown.status, StatusCode::NOT_FOUND);
    assert_eq!(data(&world, &linden).await["rooms"][0]["lessons"], both);

    for lessons in [json!([lesson(2, 1)]), json!([]), Value::Null] {
        let changed = send(&world, ADA, Method::PUT, &path, pool(lessons.clone())).await;
        assert_eq!(changed.status, StatusCode::NO_CONTENT);
        assert_eq!(data(&world, &linden).await["rooms"][0]["lessons"], lessons);
    }
}

#[sqlx::test]
async fn a_room_whose_last_lesson_goes_is_not_free_at_all_times(db: PgPool) {
    let world = world(db.clone()).await;
    let [linden, _] = schools(&world).await;
    set_times(&world, &linden).await;
    let mut body = room("Schwimmbad", 1, &[]);
    body["lessons"] = json!([{ "weekday": 1, "period": 1 }]);
    added(&world, &linden, "rooms", body).await;
    let one = json!({ "number": 1, "starts": "08:00", "ends": "08:45", "weekdays": [2] });
    let times = json!({ "starts": "2026-08-01", "ends": "2027-01-31", "periods": [one] });
    let path = format!("{linden}/term");
    let set = send(&world, ADA, Method::PUT, &path, times).await;
    assert_eq!(set.status, StatusCode::NO_CONTENT);
    assert_eq!(
        data(&world, &linden).await["rooms"][0]["lessons"],
        json!([])
    );
}
