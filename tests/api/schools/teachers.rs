use crate::{
    schools::{ADA, BOB, added, data, schools, send, set_times, world},
    support::World,
};
use axum::http::{Method, StatusCode};
use serde_json::{Value, json};
use sqlx::PgPool;

fn teacher(short: &str, subjects: &[i64], absences: &[(i16, i16)]) -> Value {
    let absences: Vec<_> = absences
        .iter()
        .map(|(weekday, period)| json!({ "weekday": weekday, "period": period }))
        .collect();
    json!({ "name": "Adler", "short": short, "hours": 13.5, "subjects": subjects, "absences": absences })
}

async fn put(world: &World, who: &str, path: &str, body: Value) -> StatusCode {
    send(world, who, Method::PUT, path, body).await.status
}

#[sqlx::test]
async fn planners_keep_the_teachers_of_a_school(db: PgPool) {
    let world = world(db).await;
    let [linden, _] = schools(&world).await;
    let teachers = format!("{linden}/teachers");
    let early = send(
        &world,
        ADA,
        Method::POST,
        &teachers,
        teacher("Adl", &[], &[]),
    )
    .await;
    assert_eq!(early.status, StatusCode::NOT_FOUND, "hours without a term");

    set_times(&world, &linden).await;
    let sport = added(&world, &linden, "subjects", json!({ "name": "Sport" })).await;
    let musik = added(&world, &linden, "subjects", json!({ "name": "Musik" })).await;
    let new = teacher("Adl", &[sport, musik], &[(1, 1), (2, 2)]);
    let id = added(&world, &linden, "teachers", new).await;
    assert_eq!(
        data(&world, &linden).await["teachers"],
        json!([{
            "id": id, "name": "Adler", "short": "Adl", "colour": null, "hours": 13.5,
            "subjects": [musik, sport],
            "absences": [{ "weekday": 1, "period": 1 }, { "weekday": 2, "period": 2 }],
        }])
    );

    let path = format!("{teachers}/{id}");
    let mut changed = teacher("Ad", &[sport], &[(2, 1)]);
    changed["colour"] = json!(" #FCE7B2 ");
    assert_eq!(
        put(&world, ADA, &path, changed).await,
        StatusCode::NO_CONTENT
    );
    let now = &data(&world, &linden).await["teachers"][0];
    assert_eq!(now["short"], "Ad");
    assert_eq!(now["colour"], "#fce7b2");
    assert_eq!(now["subjects"], json!([sport]));
    assert_eq!(now["absences"], json!([{ "weekday": 2, "period": 1 }]));

    let removed = send(&world, ADA, Method::DELETE, &path, Value::Null).await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    assert_eq!(data(&world, &linden).await["teachers"], json!([]));
    let gone = put(&world, ADA, &path, teacher("Ad", &[], &[])).await;
    assert_eq!(gone, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn a_refused_teacher_changes_nothing(db: PgPool) {
    let world = world(db).await;
    let [linden, berg] = schools(&world).await;
    for school in [&linden, &berg] {
        set_times(&world, school).await;
    }
    let foreign = added(&world, &berg, "subjects", json!({ "name": "Sport" })).await;
    added(&world, &linden, "teachers", teacher("Ber", &[], &[])).await;
    let id = added(&world, &linden, "teachers", teacher("Adl", &[], &[])).await;
    let path = format!("{linden}/teachers/{id}");
    let with = |key: &str, value: Value| {
        let mut body = teacher("Neu", &[], &[]);
        body[key] = value;
        body
    };
    for (body, refusal) in [
        (teacher("Ber", &[], &[]), StatusCode::CONFLICT),
        (teacher("Neu", &[foreign], &[]), StatusCode::NOT_FOUND),
        (teacher("Neu", &[], &[(3, 1)]), StatusCode::NOT_FOUND),
        (with("hours", json!(-1)), StatusCode::UNPROCESSABLE_ENTITY),
        (with("hours", json!(100)), StatusCode::UNPROCESSABLE_ENTITY),
        (with("name", json!(" ")), StatusCode::UNPROCESSABLE_ENTITY),
        (
            with("colour", json!("blue")),
            StatusCode::UNPROCESSABLE_ENTITY,
        ),
        (
            with("colour", json!("#fff")),
            StatusCode::UNPROCESSABLE_ENTITY,
        ),
        (with("colour", json!("")), StatusCode::UNPROCESSABLE_ENTITY),
    ] {
        assert_eq!(
            put(&world, ADA, &path, body.clone()).await,
            refusal,
            "{body}"
        );
    }
    let shorts: Vec<_> = data(&world, &linden).await["teachers"]
        .as_array()
        .unwrap()
        .iter()
        .map(|one| one["short"].clone())
        .collect();
    assert_eq!(shorts, ["Ber", "Adl"]);

    let through_his_own = path.replace(&linden, &berg);
    for path in [&path, &through_his_own] {
        let answer = put(&world, BOB, path, teacher("Bob", &[], &[])).await;
        assert_eq!(answer, StatusCode::NOT_FOUND, "{path}");
        send(&world, BOB, Method::DELETE, path, Value::Null).await;
    }
    assert_eq!(data(&world, &linden).await["teachers"][1]["short"], "Adl");
}

#[sqlx::test]
async fn absences_stay_when_the_times_change_and_go_with_their_lesson(db: PgPool) {
    let world = world(db).await;
    let [linden, _] = schools(&world).await;
    set_times(&world, &linden).await;
    let away = teacher("Adl", &[], &[(1, 1), (1, 2)]);
    added(&world, &linden, "teachers", away).await;
    let periods = [json!({ "number": 1, "starts": "07:30", "ends": "08:15", "weekdays": [1] })];
    let body = json!({ "starts": "2026-08-01", "ends": "2027-01-31", "periods": periods });
    put(&world, ADA, &format!("{linden}/term"), body).await;
    assert_eq!(
        data(&world, &linden).await["teachers"][0]["absences"],
        json!([{ "weekday": 1, "period": 1 }])
    );
}
