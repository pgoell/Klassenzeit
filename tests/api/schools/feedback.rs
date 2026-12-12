use crate::{
    schools::{ADA, ADMIN, BOB, add, school, send, world},
    support::{World, at_once},
};
use axum::http::{Method, StatusCode};
use serde_json::{Value, json};
use sqlx::PgPool;

const SOUND: &str = "data:audio/webm;codecs=opus;base64,AAAA";

/// The path to give feedback on a school that Ada plans.
async fn lindenschule(world: &World) -> String {
    let planners = school(world, "Lindenschule").await;
    assert_eq!(add(world, &planners, ADA).await, StatusCode::NO_CONTENT);
    planners.replace("planners", "feedback")
}

async fn give(world: &World, who: &str, path: &str, words: &str, recording: Value) -> StatusCode {
    let body = json!({ "page": "/schools/1", "words": words, "recording": recording });
    send(world, who, Method::POST, path, body).await.status
}

async fn given(world: &World) -> Vec<Value> {
    let answer = send(world, ADMIN, Method::GET, "/api/feedback", Value::Null).await;
    assert_eq!(answer.status, StatusCode::OK);
    serde_json::from_str(&answer.body).unwrap()
}

#[sqlx::test]
async fn the_admin_reads_hears_and_deletes_what_a_planner_says(db: PgPool) {
    let world = world(db).await;
    let path = lindenschule(&world).await;
    let words = "Bei uns gibt es\neine nullte Stunde.";
    for (words, recording) in [(words, Value::Null), ("", json!(SOUND))] {
        assert_eq!(
            give(&world, ADA, &path, words, recording).await,
            StatusCode::CREATED
        );
    }

    let all = given(&world).await;
    assert_eq!(all.len(), 2);
    assert_eq!(all[0]["recorded"], true);
    assert_eq!(all[1]["words"], words);
    assert_eq!(all[1]["recorded"], false);
    assert_eq!(all[1]["email"], ADA);
    assert_eq!(all[1]["school"], "Lindenschule");
    assert_eq!(all[1]["page"], "/schools/1");

    let spoken = format!("/api/feedback/{}", all[0]["id"]);
    let recording = format!("{spoken}/recording");
    let heard = send(&world, ADMIN, Method::GET, &recording, Value::Null).await;
    assert_eq!(heard.body, json!(SOUND).to_string());
    let written = format!("/api/feedback/{}/recording", all[1]["id"]);
    let silent = send(&world, ADMIN, Method::GET, &written, Value::Null).await;
    assert_eq!(silent.status, StatusCode::NOT_FOUND);

    let removed = send(&world, ADMIN, Method::DELETE, &spoken, Value::Null).await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    assert_eq!(given(&world).await.len(), 1);
}

#[sqlx::test]
async fn planners_and_the_admin_give_feedback_and_only_the_admin_gets_it(db: PgPool) {
    let world = world(db).await;
    let path = lindenschule(&world).await;
    give(&world, ADA, &path, "", json!(SOUND)).await;
    for (who, refusal) in [
        (BOB, StatusCode::NOT_FOUND),
        ("no session", StatusCode::UNAUTHORIZED),
    ] {
        let answer = give(&world, who, &path, "Hallo", Value::Null).await;
        assert_eq!(answer, refusal, "{who}");
    }

    let answer = give(&world, ADMIN, &path, "Hallo", Value::Null).await;
    assert_eq!(answer, StatusCode::CREATED);

    let one = format!("/api/feedback/{}", given(&world).await[0]["id"]);
    let recording = format!("{one}/recording");
    for (who, refusal) in [
        (ADA, StatusCode::FORBIDDEN),
        ("no session", StatusCode::UNAUTHORIZED),
    ] {
        for (method, path) in [
            (Method::GET, "/api/feedback"),
            (Method::GET, &recording),
            (Method::DELETE, &one),
        ] {
            let answer = send(&world, who, method.clone(), path, Value::Null).await;
            assert_eq!(answer.status, refusal, "{method} {path} by {who}");
        }
    }
    assert_eq!(given(&world).await.len(), 2);
}

#[sqlx::test]
async fn feedback_says_something_and_is_not_too_much(db: PgPool) {
    let world = world(db).await;
    let path = lindenschule(&world).await;
    let long = "ä".repeat(5001);
    for (words, recording) in [
        (" \n", Value::Null),
        ("a\0b", Value::Null),
        (&long, Value::Null),
        ("Hallo", json!("data:text/html,<script>")),
        ("Hallo", json!("https://example.com/sound")),
    ] {
        let answer = give(&world, ADA, &path, words, recording).await;
        assert_eq!(answer, StatusCode::UNPROCESSABLE_ENTITY);
    }

    let five_minutes = format!("{SOUND}{}", "A".repeat(6 * 1024 * 1024));
    let answer = give(&world, ADA, &path, "", json!(five_minutes)).await;
    assert_eq!(answer, StatusCode::CREATED);
    let too_long = format!("{SOUND}{}", "A".repeat(9 * 1024 * 1024));
    let answer = give(&world, ADA, &path, "", json!(too_long)).await;
    assert_eq!(answer, StatusCode::PAYLOAD_TOO_LARGE);

    let elsewhere = json!({ "page": "//example.com", "words": "Hallo", "recording": null });
    let answer = send(&world, ADA, Method::POST, &path, elsewhere).await;
    assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY);

    let many = (0..40).map(|_| give(&world, ADA, &path, "Hallo", Value::Null));
    let answers = at_once(many).await;
    let taken = answers.iter().filter(|one| **one == StatusCode::CREATED);
    assert_eq!(taken.count(), 29, "one was there already");
}
