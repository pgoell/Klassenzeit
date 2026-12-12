use crate::{
    schools::{ADA, ADMIN, BOB, add, school, send, world},
    support::World,
};
use axum::http::{Method, StatusCode};
use serde_json::{Value, json};
use sqlx::PgPool;

/// Two schools, the first planned by Ada and the second by Bob, as the paths of their
/// subjects.
async fn schools(world: &World) -> [String; 2] {
    let mut paths = [(); 2].map(|()| String::new());
    for (path, (name, planner)) in paths
        .iter_mut()
        .zip([("Lindenschule", ADA), ("Bergschule", BOB)])
    {
        let planners = school(world, name).await;
        assert_eq!(add(world, &planners, planner).await, StatusCode::NO_CONTENT);
        *path = planners.replace("planners", "subjects");
    }
    paths
}

async fn create(world: &World, who: &str, subjects: &str, name: &str) -> StatusCode {
    let body = json!({ "name": name });
    send(world, who, Method::POST, subjects, body).await.status
}

async fn list(world: &World, subjects: &str) -> Vec<Value> {
    let answer = send(world, ADMIN, Method::GET, subjects, Value::Null).await;
    assert_eq!(answer.status, StatusCode::OK);
    serde_json::from_str(&answer.body).unwrap()
}

async fn names(world: &World, subjects: &str) -> Vec<Value> {
    let subjects = list(world, subjects).await;
    subjects.iter().map(|one| one["name"].clone()).collect()
}

async fn path_of_first(world: &World, subjects: &str) -> String {
    format!("{subjects}/{}", list(world, subjects).await[0]["id"])
}

#[sqlx::test]
async fn planners_and_the_admin_keep_the_subjects_of_a_school(db: PgPool) {
    let world = world(db).await;
    let [linden, _] = schools(&world).await;
    for (who, name) in [(ADA, "Sport"), (ADMIN, " Ökonomie "), (ADA, "Deutsch")] {
        assert_eq!(
            create(&world, who, &linden, name).await,
            StatusCode::CREATED
        );
    }
    assert_eq!(
        names(&world, &linden).await,
        ["Deutsch", "Ökonomie", "Sport"]
    );

    let deutsch = path_of_first(&world, &linden).await;
    let body = json!({ "name": "Zeichnen" });
    let renamed = send(&world, ADA, Method::PUT, &deutsch, body.clone()).await;
    assert_eq!(renamed.status, StatusCode::NO_CONTENT);
    assert_eq!(
        names(&world, &linden).await,
        ["Ökonomie", "Sport", "Zeichnen"]
    );

    for _ in 0..2 {
        let removed = send(&world, ADA, Method::DELETE, &deutsch, Value::Null).await;
        assert_eq!(removed.status, StatusCode::NO_CONTENT);
    }
    assert_eq!(names(&world, &linden).await, ["Ökonomie", "Sport"]);
    let gone = send(&world, ADA, Method::PUT, &deutsch, body).await;
    assert_eq!(gone.status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn nobody_else_reaches_the_subjects_of_a_school(db: PgPool) {
    let world = world(db).await;
    let [linden, berg] = schools(&world).await;
    create(&world, ADA, &linden, "Deutsch").await;
    let deutsch = path_of_first(&world, &linden).await;

    for (who, refusal) in [
        (BOB, StatusCode::NOT_FOUND),
        ("no session", StatusCode::UNAUTHORIZED),
    ] {
        for (method, path) in [
            (Method::GET, &linden),
            (Method::POST, &linden),
            (Method::PUT, &deutsch),
            (Method::DELETE, &deutsch),
        ] {
            let body = json!({ "name": "Mine" });
            let answer = send(&world, who, method.clone(), path, body).await;
            assert_eq!(answer.status, refusal, "{method} {path} by {who}");
        }
    }

    let through_his_own = deutsch.replace(&linden, &berg);
    let body = json!({ "name": "Mine" });
    let renamed = send(&world, BOB, Method::PUT, &through_his_own, body).await;
    assert_eq!(renamed.status, StatusCode::NOT_FOUND);
    send(&world, BOB, Method::DELETE, &through_his_own, Value::Null).await;
    assert_eq!(names(&world, &linden).await, ["Deutsch"]);

    let nowhere = create(&world, ADMIN, "/api/schools/0/subjects", "Deutsch").await;
    assert_eq!(nowhere, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn a_school_has_each_name_once(db: PgPool) {
    let world = world(db).await;
    let [linden, berg] = schools(&world).await;
    for (who, subjects, name, answer) in [
        (ADA, &linden, "Deutsch", StatusCode::CREATED),
        (ADA, &linden, "Deutsch ", StatusCode::CONFLICT),
        (BOB, &berg, "Deutsch", StatusCode::CREATED),
        (ADA, &linden, "Sport", StatusCode::CREATED),
        (ADA, &linden, "  ", StatusCode::UNPROCESSABLE_ENTITY),
        (ADA, &linden, "a\0b", StatusCode::UNPROCESSABLE_ENTITY),
    ] {
        assert_eq!(create(&world, who, subjects, name).await, answer, "{name}");
    }

    let deutsch = path_of_first(&world, &linden).await;
    for (name, answer) in [
        ("Sport", StatusCode::CONFLICT),
        ("  ", StatusCode::UNPROCESSABLE_ENTITY),
        ("Deutsch", StatusCode::NO_CONTENT),
    ] {
        let body = json!({ "name": name });
        let renamed = send(&world, ADA, Method::PUT, &deutsch, body).await;
        assert_eq!(renamed.status, answer, "{name}");
    }
    assert_eq!(names(&world, &linden).await, ["Deutsch", "Sport"]);
}
