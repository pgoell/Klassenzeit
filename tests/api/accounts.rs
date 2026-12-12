use crate::support::{Answer, World, token};
use axum::http::{Method, StatusCode};
use serde_json::{Value, json};
use sqlx::PgPool;

const PASSWORD: &str = "correct horse battery";
const NEW_PASSWORD: &str = "staple battery horse";

async fn ask_link(world: &World, purpose: &str, email: &str, ip: &str) -> StatusCode {
    let body = json!({ "purpose": purpose, "email": email });
    world
        .send(Method::POST, "/api/links", body, &[("x-real-ip", ip)])
        .await
        .status
}

async fn set_password(world: &World, token: &str, password: &str) -> Answer {
    world
        .send(
            Method::POST,
            "/api/password",
            json!({ "token": token, "password": password }),
            &[],
        )
        .await
}

async fn log_in(world: &World, email: &str, password: &str, ip: &str) -> Answer {
    let body = json!({ "email": email, "password": password });
    world
        .send(Method::POST, "/api/session", body, &[("x-real-ip", ip)])
        .await
}

async fn session(world: &World, answer: &Answer) -> Answer {
    let cookie = answer
        .cookie
        .as_deref()
        .expect("no cookie")
        .split(';')
        .next()
        .unwrap();
    world
        .send(
            Method::GET,
            "/api/session",
            Value::Null,
            &[("cookie", cookie)],
        )
        .await
}

async fn sign_up(world: &World, email: &str) -> Answer {
    assert_eq!(
        ask_link(world, "register", email, "192.0.2.1").await,
        StatusCode::ACCEPTED
    );
    let mails = world.mails(1).await;
    set_password(world, &token(&mails[0]), PASSWORD).await
}

#[sqlx::test]
async fn a_mailed_link_makes_an_account_and_opens_a_session(db: PgPool) {
    let world = World::new(db).await;
    let signed_up = sign_up(&world, " Ada@Example.com").await;
    assert_eq!(signed_up.status, StatusCode::NO_CONTENT);

    let cookie = signed_up.cookie.as_deref().unwrap();
    for attribute in [
        "__Host-session=",
        "HttpOnly",
        "Secure",
        "SameSite=Lax",
        "Path=/",
    ] {
        assert!(
            cookie.contains(attribute),
            "{attribute} is missing in {cookie}"
        );
    }
    assert_eq!(
        session(&world, &signed_up).await.body,
        r#"{"email":"ada@example.com"}"#
    );

    let logged_in = log_in(&world, "ada@example.com", PASSWORD, "192.0.2.1").await;
    assert_eq!(logged_in.status, StatusCode::NO_CONTENT);
    let cookie = logged_in
        .cookie
        .as_deref()
        .unwrap()
        .split(';')
        .next()
        .unwrap();
    world
        .send(
            Method::DELETE,
            "/api/session",
            Value::Null,
            &[("cookie", cookie)],
        )
        .await;
    assert_eq!(
        session(&world, &logged_in).await.status,
        StatusCode::UNAUTHORIZED
    );
}

#[sqlx::test]
async fn a_new_password_ends_the_old_one_and_every_session(db: PgPool) {
    let world = World::new(db).await;
    let before = sign_up(&world, "ada@example.com").await;

    assert_eq!(
        ask_link(&world, "reset", "ada@example.com", "192.0.2.1").await,
        StatusCode::ACCEPTED
    );
    let mails = world.mails(2).await;
    assert_eq!(
        set_password(&world, &token(&mails[1]), NEW_PASSWORD)
            .await
            .status,
        StatusCode::NO_CONTENT
    );

    assert_eq!(
        session(&world, &before).await.status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        log_in(&world, "ada@example.com", PASSWORD, "192.0.2.1")
            .await
            .status,
        StatusCode::UNAUTHORIZED
    );
    assert_eq!(
        log_in(&world, "ada@example.com", NEW_PASSWORD, "192.0.2.1")
            .await
            .status,
        StatusCode::NO_CONTENT
    );
}

#[sqlx::test]
async fn a_link_works_once_and_not_after_its_hour(db: PgPool) {
    let world = World::new(db).await;
    ask_link(&world, "register", "ada@example.com", "192.0.2.1").await;
    let link = token(&world.mails(1).await[0]);
    assert_eq!(
        set_password(&world, &link, "too short").await.status,
        StatusCode::UNPROCESSABLE_ENTITY
    );
    assert_eq!(
        set_password(&world, &link, PASSWORD).await.status,
        StatusCode::NO_CONTENT
    );
    assert_eq!(
        set_password(&world, &link, NEW_PASSWORD).await.status,
        StatusCode::GONE
    );

    ask_link(&world, "reset", "ada@example.com", "192.0.2.1").await;
    let late = token(&world.mails(2).await[1]);
    let left: bool =
        sqlx::query_scalar("SELECT bool_and(expires <= now() + interval '1 hour') FROM links")
            .fetch_one(&world.db)
            .await
            .unwrap();
    assert!(left, "a link lives longer than an hour");
    sqlx::query("UPDATE links SET expires = now()")
        .execute(&world.db)
        .await
        .unwrap();
    assert_eq!(
        set_password(&world, &late, NEW_PASSWORD).await.status,
        StatusCode::GONE
    );
}

#[sqlx::test]
async fn no_answer_tells_whether_an_address_has_an_account(db: PgPool) {
    let world = World::new(db).await;
    sign_up(&world, "ada@example.com").await;

    for purpose in ["reset", "register"] {
        let known = ask_link(&world, purpose, "ada@example.com", "192.0.2.1").await;
        let unknown = ask_link(&world, purpose, "bob@example.com", "192.0.2.1").await;
        assert_eq!(
            (known, unknown),
            (StatusCode::ACCEPTED, StatusCode::ACCEPTED)
        );
    }
    let known = log_in(&world, "ada@example.com", NEW_PASSWORD, "192.0.2.1").await;
    let unknown = log_in(&world, "bob@example.com", NEW_PASSWORD, "192.0.2.1").await;
    assert_eq!((known.status, known.body), (unknown.status, unknown.body));

    let mails = world.mails(4).await;
    let to_bob = mails
        .iter()
        .filter(|mail| mail.contains("To: bob@example.com"))
        .count();
    assert_eq!(
        (mails.len(), to_bob),
        (4, 1),
        "only the sign-up may mail an address without an account"
    );
}

#[sqlx::test]
async fn used_up_recovery_mails_do_not_tell_who_has_an_account(db: PgPool) {
    let world = World::new(db).await;
    sign_up(&world, "ada@example.com").await;
    sqlx::query("INSERT INTO attempts (who) SELECT 'mails reset' FROM generate_series(1, 29)")
        .execute(&world.db)
        .await
        .unwrap();

    ask_link(&world, "reset", "ada@example.com", "192.0.2.1").await;
    world.mails(2).await;
    let known = ask_link(&world, "reset", "ada@example.com", "192.0.2.1").await;
    let unknown = ask_link(&world, "reset", "bob@example.com", "192.0.2.1").await;
    assert_eq!(
        (known, unknown),
        (StatusCode::ACCEPTED, StatusCode::ACCEPTED)
    );

    ask_link(&world, "register", "eve@example.com", "192.0.2.1").await;
    let mails = world.mails(3).await;
    let to_ada = mails
        .iter()
        .filter(|mail| mail.contains("To: ada@example.com"))
        .count();
    assert_eq!(to_ada, 2, "a mail over the limit went out");
}

#[sqlx::test]
async fn one_mailbox_gets_three_links_an_hour_however_it_is_spelled(db: PgPool) {
    let world = World::new(db).await;
    let spellings = [
        "ada@example.com",
        "a.da@example.com",
        "ada+1@example.com",
        "ada+2@example.com",
    ];
    let mut answers = Vec::new();
    for (client, email) in spellings.iter().enumerate() {
        answers.push(ask_link(&world, "register", email, &format!("192.0.2.{client}")).await);
    }
    let sent = StatusCode::ACCEPTED;
    assert_eq!(answers, [sent, sent, sent, StatusCode::TOO_MANY_REQUESTS]);
}

#[sqlx::test]
async fn one_client_or_ipv6_network_gets_ten_links_an_hour(db: PgPool) {
    let world = World::new(db).await;
    for n in 0..10 {
        let status = ask_link(
            &world,
            "register",
            &format!("user{n}@example.com"),
            &format!("2001:db8::{n}"),
        )
        .await;
        assert_eq!(status, StatusCode::ACCEPTED);
    }
    let same = ask_link(&world, "register", "more@example.com", "2001:db8::ffff").await;
    let other = ask_link(&world, "register", "more@example.com", "2001:db8:0:1::1").await;
    assert_eq!(
        (same, other),
        (StatusCode::TOO_MANY_REQUESTS, StatusCode::ACCEPTED)
    );
}

#[sqlx::test]
async fn one_client_gets_twenty_links_a_day(db: PgPool) {
    let world = World::new(db).await;
    let mut accepted = 0;
    for n in 0..30 {
        let status = ask_link(
            &world,
            "register",
            &format!("user{n}@example.com"),
            "192.0.2.1",
        )
        .await;
        accepted += i32::from(status == StatusCode::ACCEPTED);
        sqlx::query("UPDATE attempts SET at = at - interval '30 minutes'")
            .execute(&world.db)
            .await
            .unwrap();
    }
    assert_eq!(accepted, 20);
}

#[sqlx::test]
async fn a_flood_of_sign_ups_stops_and_leaves_recovery_working(db: PgPool) {
    let world = World::new(db).await;
    sign_up(&world, "ada@example.com").await;
    for n in 1..60 {
        let status = ask_link(
            &world,
            "register",
            &format!("user{n}@example.com"),
            &format!("198.51.100.{n}"),
        )
        .await;
        assert_eq!(status, StatusCode::ACCEPTED);
    }
    let sign_up = ask_link(&world, "register", "late@example.com", "203.0.113.1").await;
    let recovery = ask_link(&world, "reset", "ada@example.com", "203.0.113.1").await;
    assert_eq!(
        (sign_up, recovery),
        (StatusCode::SERVICE_UNAVAILABLE, StatusCode::ACCEPTED)
    );
    assert_eq!(world.mails(61).await.len(), 61);
}

#[sqlx::test]
async fn guessing_stops_also_when_the_guesses_come_at_once(db: PgPool) {
    let world = World::new(db).await;
    sign_up(&world, "ada@example.com").await;

    let guesses = (0..30).map(|_| log_in(&world, "ada@example.com", NEW_PASSWORD, "203.0.113.1"));
    let answers = futures(guesses).await;
    let refused = answers
        .iter()
        .filter(|answer| answer.status == StatusCode::TOO_MANY_REQUESTS)
        .count();
    assert_eq!(refused, 10);

    let guesser = log_in(&world, "ada@example.com", PASSWORD, "203.0.113.1").await;
    let owner = log_in(&world, "ada@example.com", PASSWORD, "192.0.2.1").await;
    assert_eq!(
        (guesser.status, owner.status),
        (StatusCode::TOO_MANY_REQUESTS, StatusCode::NO_CONTENT)
    );
}

#[sqlx::test]
async fn logging_in_to_an_own_account_does_not_allow_more_guesses(db: PgPool) {
    let world = World::new(db).await;
    sign_up(&world, "eve@example.com").await;
    for _ in 0..20 {
        assert_eq!(
            log_in(&world, "ada@example.com", PASSWORD, "203.0.113.1")
                .await
                .status,
            StatusCode::UNAUTHORIZED
        );
        if log_in(&world, "eve@example.com", PASSWORD, "203.0.113.1")
            .await
            .status
            != StatusCode::NO_CONTENT
        {
            break;
        }
    }
    let next = log_in(&world, "ada@example.com", PASSWORD, "203.0.113.1").await;
    assert_eq!(next.status, StatusCode::TOO_MANY_REQUESTS);
}

#[sqlx::test]
async fn guesses_from_many_clients_stop_until_the_owner_recovers_the_account(db: PgPool) {
    let world = World::new(db).await;
    sign_up(&world, "ada@example.com").await;
    sqlx::query(
        "INSERT INTO attempts (who) SELECT 'login ada@example.com' FROM generate_series(1, 100)",
    )
    .execute(&world.db)
    .await
    .unwrap();
    assert_eq!(
        log_in(&world, "ada@example.com", PASSWORD, "192.0.2.9")
            .await
            .status,
        StatusCode::TOO_MANY_REQUESTS
    );

    ask_link(&world, "reset", "ada@example.com", "192.0.2.9").await;
    set_password(&world, &token(&world.mails(2).await[1]), NEW_PASSWORD).await;
    assert_eq!(
        log_in(&world, "ada@example.com", NEW_PASSWORD, "192.0.2.9")
            .await
            .status,
        StatusCode::NO_CONTENT
    );
}

async fn futures<F: Future>(all: impl Iterator<Item = F>) -> Vec<F::Output> {
    let mut all: Vec<_> = all.map(|one| (Box::pin(one), None)).collect();
    std::future::poll_fn(|context| {
        for (one, output) in &mut all {
            if output.is_none()
                && let std::task::Poll::Ready(done) = one.as_mut().poll(context)
            {
                *output = Some(done);
            }
        }
        if all.iter().all(|(_, output)| output.is_some()) {
            std::task::Poll::Ready(())
        } else {
            std::task::Poll::Pending
        }
    })
    .await;
    all.into_iter().filter_map(|(_, output)| output).collect()
}

#[sqlx::test]
async fn the_mails_are_in_german_and_hold_the_whole_link(db: PgPool) {
    let world = World::new(db).await;
    sign_up(&world, "ada@example.com").await;
    ask_link(&world, "reset", "ada@example.com", "192.0.2.1").await;
    let mails = world.mails(2).await;
    for (mail, subject, lead) in [
        (
            &mails[0],
            "Registrierung bei Klassenzeit abschließen",
            "Öffnen Sie diesen Link, um ein Passwort zu wählen",
        ),
        (
            &mails[1],
            "Neues Passwort für Klassenzeit",
            "Öffnen Sie diesen Link, um ein neues Passwort für Ihr Konto",
        ),
    ] {
        assert!(mail.contains(&format!("Subject: {subject}\n")), "{mail}");
        assert!(mail.contains(lead), "{mail}");
        assert!(mail.contains("einmal und gilt eine Stunde"), "{mail}");
        assert!(mail.contains("Dann ignorieren Sie diese Mail"), "{mail}");
        assert_eq!(token(mail).len(), 64);
    }
}
