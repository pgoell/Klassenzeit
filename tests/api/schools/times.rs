use crate::{
    schools::{ADA, BOB, data, schools, send, world},
    support::World,
};
use axum::http::{Method, StatusCode};
use serde_json::{Value, json};
use sqlx::PgPool;

fn period(number: i16, starts: &str, ends: &str, weekdays: &[i16]) -> Value {
    json!({ "number": number, "starts": starts, "ends": ends, "weekdays": weekdays })
}

async fn set(world: &World, who: &str, school: &str, periods: &[Value]) -> StatusCode {
    let body = json!({ "starts": "2026-08-01", "ends": "2027-01-31", "periods": periods });
    let path = format!("{school}/term");
    send(world, who, Method::PUT, &path, body).await.status
}

#[sqlx::test]
async fn planners_set_the_half_year_and_the_times_of_its_lessons(db: PgPool) {
    let world = world(db).await;
    let [linden, berg] = schools(&world).await;
    assert_eq!(data(&world, &linden).await["term"], Value::Null);

    let first = [
        period(1, "08:00", "08:45", &[1, 2, 3, 4, 5]),
        period(2, "08:50", "09:35", &[1, 2, 3]),
        period(2, "09:00", "09:45", &[4]),
    ];
    let second = [
        period(1, "07:55", "08:40", &[1, 2, 3, 4, 5, 6]),
        period(2, "08:50", "09:35", &[1]),
    ];
    for periods in [&first[..], &second[..]] {
        assert_eq!(
            set(&world, ADA, &linden, periods).await,
            StatusCode::NO_CONTENT
        );
        let wanted = json!({ "starts": "2026-08-01", "ends": "2027-01-31", "periods": periods });
        assert_eq!(data(&world, &linden).await["term"], wanted);
    }
    assert_eq!(data(&world, &berg).await["term"], Value::Null);
}

#[sqlx::test]
async fn what_hangs_on_a_lesson_stays_while_the_lesson_does(db: PgPool) {
    let world = world(db).await;
    let [linden, _] = schools(&world).await;
    set(
        &world,
        ADA,
        &linden,
        &[period(1, "08:00", "08:45", &[1, 2])],
    )
    .await;
    for statement in [
        "CREATE TABLE hangs (term bigint, weekday smallint, number smallint,
             FOREIGN KEY (term, weekday, number) REFERENCES periods ON DELETE CASCADE)",
        "INSERT INTO hangs SELECT term, weekday, number FROM periods",
    ] {
        sqlx::query(statement).execute(&world.db).await.unwrap();
    }
    set(&world, ADA, &linden, &[period(1, "07:30", "08:15", &[1])]).await;
    let left: Vec<i16> = sqlx::query_scalar("SELECT weekday FROM hangs")
        .fetch_all(&world.db)
        .await
        .unwrap();
    assert_eq!(left, [1]);
}

#[sqlx::test]
async fn times_that_cannot_be_are_refused_and_change_nothing(db: PgPool) {
    let world = world(db).await;
    let [linden, _] = schools(&world).await;
    let good = [period(1, "08:00", "08:45", &[1])];
    set(&world, ADA, &linden, &good).await;
    for bad in [
        vec![period(1, "08:45", "08:00", &[1])],
        vec![period(1, "25:00", "26:00", &[1])],
        vec![period(1, "", "08:45", &[1])],
        vec![period(1, "08:00", "08:45", &[7])],
        vec![period(0, "08:00", "08:45", &[1])],
        vec![period(1, "08:00", "08:45", &[1, 1])],
        vec![
            period(1, "08:00", "08:45", &[1]),
            period(2, "08:40", "09:25", &[1]),
        ],
    ] {
        let answer = set(&world, ADA, &linden, &bad).await;
        assert_eq!(answer, StatusCode::UNPROCESSABLE_ENTITY, "{bad:?}");
    }
    for (starts, ends) in [("2027-01-31", "2026-08-01"), ("2026-02-30", "2026-08-01")] {
        let body = json!({ "starts": starts, "ends": ends, "periods": good });
        let path = format!("{linden}/term");
        let answer = send(&world, ADA, Method::PUT, &path, body).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY);
    }
    assert_eq!(
        data(&world, &linden).await["term"]["periods"],
        json!([period(1, "08:00", "08:45", &[1])])
    );
}

#[sqlx::test]
async fn nobody_else_reaches_the_data_of_a_school(db: PgPool) {
    let world = world(db).await;
    let [linden, _] = schools(&world).await;
    for (who, refusal) in [
        (BOB, StatusCode::NOT_FOUND),
        ("no session", StatusCode::UNAUTHORIZED),
    ] {
        let path = format!("{linden}/data");
        let answer = send(&world, who, Method::GET, &path, Value::Null).await;
        assert_eq!(answer.status, refusal, "{who}");
        assert_eq!(set(&world, who, &linden, &[]).await, refusal, "{who}");
    }
}
