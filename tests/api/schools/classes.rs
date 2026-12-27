use crate::{
    schools::{ADA, ADMIN, BOB, added, data, schools, send, set_times, world},
    support::World,
};
use axum::http::{Method, StatusCode};
use serde_json::{Value, json};
use sqlx::PgPool;

/// What a class needs, in the first of two schools. Both have lesson times.
struct School {
    path: String,
    other: String,
    deutsch: i64,
    adler: i64,
    room: i64,
    curriculum: i64,
}

fn curriculum(grades: (i16, i16), subjects: &[(i64, f64)]) -> Value {
    let subjects: Vec<_> = subjects
        .iter()
        .map(|(subject, hours)| json!({ "subject": subject, "hours": hours }))
        .collect();
    json!({ "track": "Grundschule", "first_grade": grades.0, "last_grade": grades.1, "subjects": subjects })
}

impl School {
    async fn new(world: &World) -> Self {
        let [path, other] = schools(world).await;
        for school in [&path, &other] {
            set_times(world, school).await;
        }
        let deutsch = added(world, &path, "subjects", json!({ "name": "Deutsch" })).await;
        let teacher =
            json!({ "name": "Adler", "short": "Adl", "hours": 25, "subjects": [], "absences": [] });
        let adler = added(world, &path, "teachers", teacher).await;
        let room = json!({ "name": "204", "units_at_once": 1, "subjects": [] });
        let room = added(world, &path, "rooms", room).await;
        let hours = curriculum((3, 4), &[(deutsch, 6.5)]);
        let curriculum = added(world, &path, "curricula", hours).await;
        Self {
            path,
            other,
            deutsch,
            adler,
            room,
            curriculum,
        }
    }

    fn class(&self, name: &str) -> Value {
        json!({
            "name": name,
            "curriculum": self.curriculum,
            "room": self.room,
            "teachers": [self.adler],
            "subjects": [],
        })
    }
}

async fn ask(world: &World, who: &str, method: Method, path: &str, body: Value) -> StatusCode {
    send(world, who, method, path, body).await.status
}

#[sqlx::test]
async fn planners_keep_the_curricula_of_a_school(db: PgPool) {
    let world = world(db).await;
    let School {
        path,
        other,
        deutsch,
        curriculum: id,
        ..
    } = School::new(&world).await;
    assert_eq!(
        data(&world, &path).await["curricula"],
        json!([{
            "id": id, "track": "Grundschule", "first_grade": 3, "last_grade": 4,
            "subjects": [{ "subject": deutsch, "hours": 6.5 }],
        }])
    );
    added(&world, &path, "curricula", curriculum((1, 2), &[])).await;
    let one = format!("{path}/curricula/{id}");
    let foreign = added(&world, &other, "subjects", json!({ "name": "Deutsch" })).await;
    for (body, refusal) in [
        (curriculum((1, 4), &[]), StatusCode::CONFLICT),
        (curriculum((3, 3), &[(foreign, 5.0)]), StatusCode::NOT_FOUND),
        (curriculum((4, 3), &[]), StatusCode::UNPROCESSABLE_ENTITY),
        (curriculum((3, 14), &[]), StatusCode::UNPROCESSABLE_ENTITY),
        (
            curriculum((3, 3), &[(deutsch, 0.0)]),
            StatusCode::UNPROCESSABLE_ENTITY,
        ),
    ] {
        let answer = ask(&world, ADA, Method::PUT, &one, body.clone()).await;
        assert_eq!(answer, refusal, "{body}");
    }

    let mut changed = curriculum((3, 3), &[(deutsch, 5.0)]);
    changed["track"] = json!("Realschule");
    let answer = ask(&world, ADA, Method::PUT, &one, changed).await;
    assert_eq!(answer, StatusCode::NO_CONTENT);
    let now = &data(&world, &path).await["curricula"][1];
    assert_eq!(now["track"], "Realschule");
    assert_eq!(now["subjects"][0]["hours"], 5.0);
    let removed = ask(&world, ADA, Method::DELETE, &one, Value::Null).await;
    assert_eq!(removed, StatusCode::NO_CONTENT);
    let tracks: Vec<String> = sqlx::query_scalar("SELECT name FROM tracks")
        .fetch_all(&world.db)
        .await
        .unwrap();
    assert_eq!(tracks, ["Grundschule"]);
}

#[sqlx::test]
async fn planners_keep_the_classes_of_a_school(db: PgPool) {
    let world = world(db).await;
    let school = School::new(&world).await;
    let path = &school.path;
    added(&world, path, "classes", school.class("10a")).await;
    let id = added(&world, path, "classes", school.class("3a")).await;
    let mut wanted = school.class("3a");
    wanted["id"] = json!(id);
    assert_eq!(data(&world, path).await["classes"][0], wanted);

    let one = format!("{path}/classes/{id}");
    let schwimmen = added(&world, path, "subjects", json!({ "name": "Schwimmen" })).await;
    let mut bare = school.class("3b");
    bare["room"] = Value::Null;
    bare["teachers"] = json!([]);
    bare["subjects"] = json!([
        { "subject": schwimmen, "hours": 3.0 },
        { "subject": school.deutsch, "hours": 0.0 },
    ]);
    let answer = ask(&world, ADA, Method::PUT, &one, bare.clone()).await;
    assert_eq!(answer, StatusCode::NO_CONTENT);
    bare["id"] = json!(id);
    bare["subjects"] = json!([
        { "subject": school.deutsch, "hours": 0.0 },
        { "subject": schwimmen, "hours": 3.0 },
    ]);
    assert_eq!(data(&world, path).await["classes"][0], bare);

    for (subjects, refusal) in [
        (
            json!([{ "subject": schwimmen, "hours": -1.0 }]),
            StatusCode::UNPROCESSABLE_ENTITY,
        ),
        (
            json!([{ "subject": schwimmen, "hours": 100.0 }]),
            StatusCode::UNPROCESSABLE_ENTITY,
        ),
        (
            json!([
                { "subject": schwimmen, "hours": 2.0 },
                { "subject": schwimmen, "hours": 3.0 },
            ]),
            StatusCode::CONFLICT,
        ),
    ] {
        let mut wrong = school.class("3b");
        wrong["subjects"] = subjects;
        let answer = ask(&world, ADA, Method::PUT, &one, wrong.clone()).await;
        assert_eq!(answer, refusal, "{wrong}");
    }

    let answer = ask(&world, ADA, Method::PUT, &one, school.class("10a")).await;
    assert_eq!(answer, StatusCode::CONFLICT);
    let removed = ask(&world, ADA, Method::DELETE, &one, Value::Null).await;
    assert_eq!(removed, StatusCode::NO_CONTENT);
    assert_eq!(
        data(&world, path).await["classes"]
            .as_array()
            .unwrap()
            .len(),
        1
    );
}

#[sqlx::test]
async fn nothing_of_one_school_gets_into_another(db: PgPool) {
    let world = world(db).await;
    let school = School::new(&world).await;
    let other = &school.other;
    let own = added(&world, other, "curricula", curriculum((1, 4), &[])).await;
    for (key, value) in [
        ("curriculum", json!(school.curriculum)),
        ("room", json!(school.room)),
        ("teachers", json!([school.adler])),
        (
            "subjects",
            json!([{ "subject": school.deutsch, "hours": 2.0 }]),
        ),
    ] {
        let mut body = json!({ "name": "1a", "curriculum": own, "room": null, "teachers": [] });
        body[key] = value;
        let path = format!("{other}/classes");
        let answer = ask(&world, BOB, Method::POST, &path, body).await;
        assert_eq!(answer, StatusCode::NOT_FOUND, "{key}");
    }

    let class = added(&world, &school.path, "classes", school.class("3a")).await;
    for (kind, id, body) in [
        ("classes", class, school.class("Bob")),
        ("curricula", school.curriculum, curriculum((1, 1), &[])),
    ] {
        for path in [&school.path, other] {
            let path = format!("{path}/{kind}/{id}");
            let answer = ask(&world, BOB, Method::PUT, &path, body.clone()).await;
            assert_eq!(answer, StatusCode::NOT_FOUND, "{path}");
            ask(&world, BOB, Method::DELETE, &path, Value::Null).await;
        }
    }
    let now = data(&world, &school.path).await;
    assert_eq!(now["classes"][0]["name"], "3a");
    assert_eq!(now["curricula"][0]["first_grade"], 3);
}

#[sqlx::test]
async fn what_a_class_needs_stays_until_the_school_goes(db: PgPool) {
    let world = world(db).await;
    let school = School::new(&world).await;
    let path = &school.path;
    let schwimmen = added(&world, path, "subjects", json!({ "name": "Schwimmen" })).await;
    let mut class = school.class("3a");
    class["subjects"] = json!([{ "subject": schwimmen, "hours": 3.0 }]);
    added(&world, path, "classes", class).await;
    for (kind, id) in [
        ("subjects", school.deutsch),
        ("subjects", schwimmen),
        ("rooms", school.room),
        ("curricula", school.curriculum),
    ] {
        let one = format!("{path}/{kind}/{id}");
        let answer = ask(&world, ADA, Method::DELETE, &one, Value::Null).await;
        assert_eq!(answer, StatusCode::CONFLICT, "{kind}");
    }
    let teacher = format!("{path}/teachers/{}", school.adler);
    let answer = ask(&world, ADA, Method::DELETE, &teacher, Value::Null).await;
    assert_eq!(answer, StatusCode::NO_CONTENT);
    assert_eq!(
        data(&world, path).await["classes"][0]["teachers"],
        json!([])
    );

    let answer = ask(&world, ADMIN, Method::DELETE, path, Value::Null).await;
    assert_eq!(answer, StatusCode::NO_CONTENT);
    let left: i64 = sqlx::query_scalar("SELECT count(*) FROM schools")
        .fetch_one(&world.db)
        .await
        .unwrap();
    assert_eq!(left, 1);
}
