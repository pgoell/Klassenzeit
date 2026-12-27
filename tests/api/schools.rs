mod classes;
mod feedback;
mod rooms;
mod subjects;
mod teachers;
mod times;

use crate::support::{Answer, World};
use axum::http::{Method, StatusCode};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use sqlx::PgPool;

pub const ADMIN: &str = "admin@example.com";
pub const ADA: &str = "ada@example.com";
pub const BOB: &str = "bob@example.com";

/// A world in which these three have an account and an open session each. Signing up is
/// tested with the accounts.
pub async fn world(db: PgPool) -> World {
    let world = World::new(db).await;
    for email in [ADMIN, ADA, BOB] {
        sqlx::query(
            "WITH account AS (INSERT INTO accounts (email, password) VALUES ($1, '') RETURNING id)
             INSERT INTO sessions (token, account, expires)
             SELECT $2, id, now() + interval '1 hour' FROM account",
        )
        .bind(email)
        .bind(Sha256::digest(email).to_vec())
        .execute(&world.db)
        .await
        .unwrap();
    }
    world
}

pub async fn send(world: &World, who: &str, method: Method, path: &str, body: Value) -> Answer {
    let cookie = format!("__Host-session={who}");
    world.send(method, path, body, &[("cookie", &cookie)]).await
}

async fn overview(world: &World, who: &str) -> Value {
    let answer = send(world, who, Method::GET, "/api/schools", Value::Null).await;
    assert_eq!(answer.status, StatusCode::OK);
    serde_json::from_str(&answer.body).unwrap()
}

/// Creates a school as the admin and gives the path of its planners.
pub async fn school(world: &World, name: &str) -> String {
    let body = json!({ "name": name, "state": "HE" });
    let created = send(world, ADMIN, Method::POST, "/api/schools", body).await;
    assert_eq!(created.status, StatusCode::CREATED);
    let all = overview(world, ADMIN).await;
    let school = all["schools"]
        .as_array()
        .unwrap()
        .iter()
        .find(|school| school["name"] == name)
        .unwrap();
    format!("/api/schools/{}/planners", school["id"])
}

pub async fn add(world: &World, planners: &str, email: &str) -> StatusCode {
    let body = json!({ "email": email });
    send(world, ADMIN, Method::POST, planners, body)
        .await
        .status
}

/// Two schools, the first planned by Ada and the second by Bob, as their paths.
pub async fn schools(world: &World) -> [String; 2] {
    let mut paths = [(); 2].map(|()| String::new());
    for (path, (name, planner)) in paths
        .iter_mut()
        .zip([("Lindenschule", ADA), ("Bergschule", BOB)])
    {
        let planners = school(world, name).await;
        assert_eq!(add(world, &planners, planner).await, StatusCode::NO_CONTENT);
        *path = planners.replace("/planners", "");
    }
    paths
}

/// All that is entered at the school, as the admin sees it.
pub async fn data(world: &World, school: &str) -> Value {
    let path = format!("{school}/data");
    let answer = send(world, ADMIN, Method::GET, &path, Value::Null).await;
    assert_eq!(answer.status, StatusCode::OK);
    serde_json::from_str(&answer.body).unwrap()
}

/// A half-year with two lessons on Monday and Tuesday.
pub async fn set_times(world: &World, school: &str) {
    let periods = [1, 2].map(|number| {
        let (starts, ends) = (format!("0{}:00", number + 7), format!("0{}:45", number + 7));
        json!({ "number": number, "starts": starts, "ends": ends, "weekdays": [1, 2] })
    });
    let body = json!({ "starts": "2026-08-01", "ends": "2027-01-31", "periods": periods });
    let set = send(world, ADMIN, Method::PUT, &format!("{school}/term"), body).await;
    assert_eq!(set.status, StatusCode::NO_CONTENT);
}

/// Adds something to a school as the admin and gives its id.
pub async fn added(world: &World, school: &str, kind: &str, body: Value) -> i64 {
    let path = format!("{school}/{kind}");
    let answer = send(world, ADMIN, Method::POST, &path, body).await;
    assert_eq!(answer.status, StatusCode::CREATED, "{kind}");
    let all = data(world, school).await;
    let ids = all[kind].as_array().unwrap().iter();
    ids.map(|one| one["id"].as_i64().unwrap()).max().unwrap()
}

#[sqlx::test]
async fn planners_see_their_own_school_and_no_other(db: PgPool) {
    let world = world(db).await;
    let lindenschule = school(&world, "Lindenschule").await;
    let bergschule = school(&world, "Bergschule").await;
    assert_eq!(
        add(&world, &lindenschule, " Ada@example.com").await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(add(&world, &bergschule, BOB).await, StatusCode::NO_CONTENT);

    let ada = overview(&world, ADA).await;
    assert_eq!(ada["admin"], false);
    assert_eq!(ada["schools"].as_array().unwrap().len(), 1);
    assert_eq!(ada["schools"][0]["name"], "Lindenschule");
    assert_eq!(ada["schools"][0]["state"], "HE");
    assert_eq!(ada["schools"][0]["planners"], json!([]));
}

#[sqlx::test]
async fn an_account_without_a_school_sees_none(db: PgPool) {
    let world = world(db).await;
    school(&world, "Lindenschule").await;
    assert_eq!(
        overview(&world, ADA).await,
        json!({ "email": ADA, "admin": false, "schools": [] })
    );
}

#[sqlx::test]
async fn the_admin_sees_every_school_and_who_plans_for_it(db: PgPool) {
    let world = world(db).await;
    let planners = school(&world, "Lindenschule").await;
    school(&world, "Bergschule").await;
    for email in [BOB, ADA, ADA] {
        assert_eq!(add(&world, &planners, email).await, StatusCode::NO_CONTENT);
    }

    let all = overview(&world, ADMIN).await;
    assert_eq!(all["admin"], true);
    assert_eq!(all["schools"][0]["name"], "Bergschule");
    assert_eq!(all["schools"][0]["planners"], json!([]));
    let of_lindenschule = all["schools"][1]["planners"].as_array().unwrap();
    assert_eq!(of_lindenschule.len(), 2);
    assert_eq!(of_lindenschule[0]["email"], ADA);

    let ada = format!("{planners}/{}", of_lindenschule[0]["id"]);
    let removed = send(&world, ADMIN, Method::DELETE, &ada, Value::Null).await;
    assert_eq!(removed.status, StatusCode::NO_CONTENT);
    assert_eq!(overview(&world, ADA).await["schools"], json!([]));
    assert_eq!(
        overview(&world, BOB).await["schools"][0]["name"],
        "Lindenschule"
    );
}

#[sqlx::test]
async fn only_the_admin_changes_anything(db: PgPool) {
    let world = world(db).await;
    let planners = school(&world, "Lindenschule").await;
    add(&world, &planners, ADA).await;
    let linden = planners.trim_end_matches("/planners");
    let before = overview(&world, ADMIN).await;
    let ada = format!("{planners}/{}", before["schools"][0]["planners"][0]["id"]);

    for (method, path, body) in [
        (
            Method::POST,
            "/api/schools",
            json!({ "name": "Mine", "state": "HE" }),
        ),
        (Method::POST, planners.as_str(), json!({ "email": BOB })),
        (Method::DELETE, ada.as_str(), Value::Null),
        (
            Method::PUT,
            linden,
            json!({ "name": "Mine", "state": "HE" }),
        ),
        (Method::DELETE, linden, Value::Null),
    ] {
        for (who, refusal) in [
            (ADA, StatusCode::FORBIDDEN),
            (BOB, StatusCode::FORBIDDEN),
            ("no session", StatusCode::UNAUTHORIZED),
        ] {
            let answer = send(&world, who, method.clone(), path, body.clone()).await;
            assert_eq!(answer.status, refusal, "{method} {path} by {who}");
        }
    }
    let unknown = send(
        &world,
        "no session",
        Method::GET,
        "/api/schools",
        Value::Null,
    )
    .await;
    assert_eq!(unknown.status, StatusCode::UNAUTHORIZED);
    assert_eq!(overview(&world, ADMIN).await, before);
}

#[sqlx::test]
async fn the_admin_changes_and_deletes_a_school(db: PgPool) {
    let world = world(db).await;
    let planners = school(&world, "Lindenschule").await;
    school(&world, "Bergschule").await;
    add(&world, &planners, ADA).await;
    let linden = planners.trim_end_matches("/planners");
    let subjects = format!("{linden}/subjects");
    let deutsch = json!({ "name": "Deutsch" });
    send(&world, ADA, Method::POST, &subjects, deutsch).await;

    let body = json!({ "name": " Talschule ", "state": "BY" });
    let changed = send(&world, ADMIN, Method::PUT, linden, body.clone()).await;
    assert_eq!(changed.status, StatusCode::NO_CONTENT);
    let of_ada = &overview(&world, ADA).await["schools"][0];
    assert_eq!(of_ada["name"], "Talschule");
    assert_eq!(of_ada["state"], "BY");
    let nameless = json!({ "name": " ", "state": "BY" });
    let refused = send(&world, ADMIN, Method::PUT, linden, nameless).await;
    assert_eq!(refused.status, StatusCode::UNPROCESSABLE_ENTITY);

    for _ in 0..2 {
        let removed = send(&world, ADMIN, Method::DELETE, linden, Value::Null).await;
        assert_eq!(removed.status, StatusCode::NO_CONTENT);
    }
    assert_eq!(overview(&world, ADA).await["schools"], json!([]));
    let left = overview(&world, ADMIN).await;
    assert_eq!(left["schools"].as_array().unwrap().len(), 1);
    assert_eq!(left["schools"][0]["name"], "Bergschule");
    let gone = send(&world, ADMIN, Method::PUT, linden, body).await;
    assert_eq!(gone.status, StatusCode::NOT_FOUND);
}

#[sqlx::test]
async fn bad_schools_and_unknown_planners_are_refused(db: PgPool) {
    let world = world(db).await;
    for body in [
        json!({ "name": "  ", "state": "HE" }),
        json!({ "name": "a".repeat(201), "state": "HE" }),
        json!({ "name": "Linden\0schule", "state": "HE" }),
        json!({ "name": "Lindenschule", "state": "XX" }),
    ] {
        let answer = send(&world, ADMIN, Method::POST, "/api/schools", body).await;
        assert_eq!(answer.status, StatusCode::UNPROCESSABLE_ENTITY);
    }
    assert_eq!(overview(&world, ADMIN).await["schools"], json!([]));

    let planners = school(&world, "Lindenschule").await;
    assert_eq!(
        add(&world, &planners, "no address").await,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        add(&world, &planners, "nobody@example.com").await,
        StatusCode::NOT_FOUND
    );
    assert_eq!(
        add(&world, "/api/schools/0/planners", ADA).await,
        StatusCode::NOT_FOUND
    );
}

/// The code and the table each list the states.
#[sqlx::test]
async fn every_state_can_have_a_school(db: PgPool) {
    let world = world(db).await;
    for state in "BW BY BE BB HB HH HE MV NI NW RP SL SN ST SH TH".split(' ') {
        let body = json!({ "name": state, "state": state });
        let created = send(&world, ADMIN, Method::POST, "/api/schools", body).await;
        assert_eq!(created.status, StatusCode::CREATED, "{state}");
    }
    let all = overview(&world, ADMIN).await;
    for school in all["schools"].as_array().unwrap() {
        assert_eq!(school["name"], school["state"]);
    }
}

#[sqlx::test]
async fn each_school_chooses_whether_subjects_or_teachers_have_colours(db: PgPool) {
    let world = world(db).await;
    let [linden, berg] = schools(&world).await;
    assert_eq!(data(&world, &linden).await["colour_by"], "subjects");
    assert_eq!(data(&world, &berg).await["colour_by"], "subjects");

    let path = format!("{linden}/colours");
    let switched = send(
        &world,
        ADA,
        Method::PUT,
        &path,
        json!({ "colour_by": "teachers" }),
    )
    .await;
    assert_eq!(switched.status, StatusCode::NO_CONTENT);
    assert_eq!(data(&world, &linden).await["colour_by"], "teachers");
    assert_eq!(data(&world, &berg).await["colour_by"], "subjects");

    let outsider = send(
        &world,
        BOB,
        Method::PUT,
        &path,
        json!({ "colour_by": "subjects" }),
    )
    .await;
    assert_eq!(outsider.status, StatusCode::NOT_FOUND);
    let bogus = send(
        &world,
        ADA,
        Method::PUT,
        &path,
        json!({ "colour_by": "rooms" }),
    )
    .await;
    assert_eq!(bogus.status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(data(&world, &linden).await["colour_by"], "teachers");
}
