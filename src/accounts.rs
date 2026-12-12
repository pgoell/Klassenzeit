//! Accounts: a mailed link proves the address and lets its owner choose a password.
//!
//! Signing up and recovering a password are the same steps with another mail, so no
//! account exists on an address its owner has not opened. No answer says whether an
//! address has an account.

mod mail;
mod password;
mod store;

use std::{error::Error, net::IpAddr, sync::Arc, time::Duration};

use axum::{
    Json, Router,
    extract::{FromRef, FromRequestParts, State},
    http::{HeaderMap, StatusCode, request::Parts},
    response::{IntoResponse, Response},
    routing::{get, post},
};
use axum_extra::extract::cookie::{Cookie, CookieJar, SameSite};
use serde::{Deserialize, Serialize};
use sqlx::PgPool;

use crate::Config;
use mail::Mailer;
pub use mail::address;
use password::Passwords;
use store::{DAY, HOUR, Limit, Store};

const SESSION_COOKIE: &str = "__Host-session";
const SESSION_LIFE: Duration = Duration::from_hours(30 * 24);
const LINK_LIFE: Duration = HOUR;

const LINKS_PER_CLIENT: Limit = Limit {
    count: 10,
    within: HOUR,
};
/// A third of the day's sign-up mails, so one client cannot use them up.
const LINKS_PER_CLIENT_A_DAY: Limit = Limit {
    count: 20,
    within: DAY,
};
const LINKS_PER_ADDRESS: Limit = Limit {
    count: 3,
    within: HOUR,
};
/// The two add up to less than the 100 mails a day of Resend's free plan. They are apart
/// so that a flood of sign-ups cannot use up the mails that recover a password.
const SIGN_UP_MAILS: Limit = Limit {
    count: 60,
    within: DAY,
};
const RECOVERY_MAILS: Limit = Limit {
    count: 30,
    within: DAY,
};
const FAILED_LOGINS_PER_CLIENT: Limit = Limit {
    count: 20,
    within: Duration::from_mins(15),
};
/// Higher than the limit per client, so that one client cannot lock an account's owner out.
const FAILED_LOGINS_PER_ACCOUNT: Limit = Limit {
    count: 100,
    within: HOUR,
};

struct Accounts {
    store: Store,
    mailer: Mailer,
    passwords: Passwords,
    url: String,
}

type Shared = State<Arc<Accounts>>;

pub fn routes(config: &Config) -> Result<Router, Box<dyn Error>> {
    let accounts = Accounts {
        store: Store(config.database.clone()),
        mailer: Mailer::new(&config.smtp, &config.mail_from)?,
        passwords: Passwords::new()?,
        url: config.url.clone(),
    };
    Ok(Router::new()
        .route("/links", post(send_link))
        .route("/password", post(set_password))
        .route("/session", get(session).post(log_in).delete(log_out))
        .with_state(Arc::new(accounts)))
}

enum Failure {
    BadAddress,
    BadPassword,
    WrongLogin,
    NoSession,
    DeadLink,
    TooMany,
    MailsUsedUp,
    Internal(Box<dyn Error + Send + Sync>),
}

impl<E: Into<Box<dyn Error + Send + Sync>>> From<E> for Failure {
    fn from(error: E) -> Self {
        Self::Internal(error.into())
    }
}

impl IntoResponse for Failure {
    fn into_response(self) -> Response {
        match self {
            Self::BadAddress | Self::BadPassword => StatusCode::UNPROCESSABLE_ENTITY,
            Self::WrongLogin | Self::NoSession => StatusCode::UNAUTHORIZED,
            Self::DeadLink => StatusCode::GONE,
            Self::TooMany => StatusCode::TOO_MANY_REQUESTS,
            Self::MailsUsedUp => StatusCode::SERVICE_UNAVAILABLE,
            Self::Internal(error) => {
                eprintln!("accounts: {error}");
                StatusCode::INTERNAL_SERVER_ERROR
            }
        }
        .into_response()
    }
}

#[derive(Clone, Copy, Deserialize)]
#[serde(rename_all = "lowercase")]
enum Purpose {
    Register,
    Reset,
}

#[derive(Deserialize)]
struct LinkRequest {
    email: String,
    purpose: Purpose,
}

/// The token stands after the `#`, which a browser sends to no server, so no log has it.
fn password_page(url: &str, token: &str) -> String {
    format!("{url}/password#{token}")
}

/// Answers before it looks the account up, so neither the answer nor the time it takes
/// tells whether the address has one.
async fn send_link(
    State(accounts): Shared,
    headers: HeaderMap,
    Json(request): Json<LinkRequest>,
) -> Result<StatusCode, Failure> {
    let email = mail::address(&request.email).ok_or(Failure::BadAddress)?;
    let client = client(&headers);
    let by_client = format!("links {client}");
    let by_client_today = format!("links today {client}");
    let by_mailbox = format!("links {}", mail::mailbox(&email));
    let store = &accounts.store;
    if !store.allow(&by_client, LINKS_PER_CLIENT).await?
        || !store
            .allow(&by_client_today, LINKS_PER_CLIENT_A_DAY)
            .await?
        || !store.allow(&by_mailbox, LINKS_PER_ADDRESS).await?
    {
        return Err(Failure::TooMany);
    }
    if matches!(request.purpose, Purpose::Register)
        && !store.allow("mails register", SIGN_UP_MAILS).await?
    {
        return Err(Failure::MailsUsedUp);
    }
    tokio::spawn(async move {
        if let Err(error) = mail_link(&accounts, &email, request.purpose).await {
            eprintln!("accounts: a mail was not sent: {error}");
        }
    });
    Ok(StatusCode::ACCEPTED)
}

/// Mails no link to recover an address without an account. When the day's recovery mails
/// are used up only the log says so: they are counted for accounts alone, so an answer
/// would tell who has one.
async fn mail_link(
    accounts: &Accounts,
    email: &str,
    purpose: Purpose,
) -> Result<(), Box<dyn Error + Send + Sync>> {
    let known = accounts.store.has_account(email).await?;
    if matches!(purpose, Purpose::Reset) {
        if !known {
            return Ok(());
        }
        if !accounts.store.allow("mails reset", RECOVERY_MAILS).await? {
            return Err("the day's recovery mails are used up".into());
        }
    }
    let token = accounts.store.add_link(email, LINK_LIFE).await?;
    let link = password_page(&accounts.url, &token);
    accounts.mailer.send_link(email, &link, known).await
}

#[derive(Deserialize)]
struct NewPassword {
    token: String,
    password: String,
}

async fn set_password(
    State(accounts): Shared,
    jar: CookieJar,
    Json(request): Json<NewPassword>,
) -> Result<(StatusCode, CookieJar), Failure> {
    if !password::is_acceptable(&request.password) {
        return Err(Failure::BadPassword);
    }
    let email = accounts
        .store
        .take_link(&request.token)
        .await?
        .ok_or(Failure::DeadLink)?;
    let hash = accounts.passwords.hash(request.password).await?;
    let account = accounts.store.set_password(&email, &hash).await?;
    accounts.store.forget(&logins_to(&email)).await?;
    open_session(&accounts, jar, account).await
}

#[derive(Deserialize)]
struct Login {
    email: String,
    password: String,
}

/// An attempt counts as failed until the password proves right, so guesses sent at the
/// same time all count.
async fn log_in(
    State(accounts): Shared,
    headers: HeaderMap,
    jar: CookieJar,
    Json(request): Json<Login>,
) -> Result<(StatusCode, CookieJar), Failure> {
    let email = mail::address(&request.email).ok_or(Failure::WrongLogin)?;
    let store = &accounts.store;
    let by_client = format!("login {}", client(&headers));
    let by_account = logins_to(&email);
    if !store.allow(&by_client, FAILED_LOGINS_PER_CLIENT).await?
        || !store.allow(&by_account, FAILED_LOGINS_PER_ACCOUNT).await?
    {
        return Err(Failure::TooMany);
    }

    let (account, hash) = store.password(&email).await?.unzip();
    let right = accounts.passwords.verify(request.password, hash).await?;
    let account = account.filter(|_| right).ok_or(Failure::WrongLogin)?;
    store.forget_latest(&by_client).await?;
    store.forget_latest(&by_account).await?;
    open_session(&accounts, jar, account).await
}

async fn open_session(
    accounts: &Accounts,
    jar: CookieJar,
    account: i64,
) -> Result<(StatusCode, CookieJar), Failure> {
    let token = accounts.store.add_session(account, SESSION_LIFE).await?;
    let mut cookie = session_cookie(token);
    cookie.set_max_age(Some(SESSION_LIFE.try_into()?));
    Ok((StatusCode::NO_CONTENT, jar.add(cookie)))
}

/// The `__Host-` prefix makes a browser refuse the cookie unless it is `Secure`, has the
/// path `/` and names no domain.
fn session_cookie(token: String) -> Cookie<'static> {
    Cookie::build((SESSION_COOKIE, token))
        .path("/")
        .secure(true)
        .http_only(true)
        .same_site(SameSite::Lax)
        .build()
}

#[derive(Serialize)]
struct Session {
    email: String,
}

async fn session(State(accounts): Shared, jar: CookieJar) -> Result<Json<Session>, Failure> {
    let Account { email, .. } = logged_in(&accounts.store, &jar).await?;
    Ok(Json(Session { email }))
}

/// The account that is asking. A handler that takes it answers 401 without a session.
pub struct Account {
    pub id: i64,
    pub email: String,
}

impl<S: Sync> FromRequestParts<S> for Account
where
    PgPool: FromRef<S>,
{
    type Rejection = Response;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Response> {
        let store = Store(PgPool::from_ref(state));
        logged_in(&store, &CookieJar::from_headers(&parts.headers))
            .await
            .map_err(Failure::into_response)
    }
}

async fn logged_in(store: &Store, jar: &CookieJar) -> Result<Account, Failure> {
    let cookie = jar.get(SESSION_COOKIE).ok_or(Failure::NoSession)?;
    let (id, email) = store
        .session(cookie.value())
        .await?
        .ok_or(Failure::NoSession)?;
    Ok(Account { id, email })
}

async fn log_out(
    State(accounts): Shared,
    jar: CookieJar,
) -> Result<(StatusCode, CookieJar), Failure> {
    if let Some(cookie) = jar.get(SESSION_COOKIE) {
        accounts.store.end_session(cookie.value()).await?;
    }
    Ok((
        StatusCode::NO_CONTENT,
        jar.remove(session_cookie(String::new())),
    ))
}

fn logins_to(email: &str) -> String {
    format!("login {email}")
}

/// Who is asking, as the reverse proxy saw it. One household or one server has a whole
/// IPv6 /64 to itself, so the rest of such an address is left out.
///
/// With no proxy in front there is no header, and all clients share one limit.
fn client(headers: &HeaderMap) -> String {
    let ip = headers
        .get("x-real-ip")
        .and_then(|value| value.to_str().ok())
        .and_then(|ip| ip.parse().ok());
    match ip {
        Some(IpAddr::V4(ip)) => ip.to_string(),
        Some(IpAddr::V6(ip)) => format!("{:x?}", &ip.segments()[..4]),
        None => "unknown".into(),
    }
}
