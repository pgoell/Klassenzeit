use std::time::Duration;

use sha2::{Digest, Sha256};
use sqlx::{PgPool, Result};

pub const HOUR: Duration = Duration::from_hours(1);
pub const DAY: Duration = Duration::from_hours(24);

#[derive(Clone, Copy)]
pub struct Limit {
    pub count: i64,
    pub within: Duration,
}

/// Tokens are stored as hashes, so a copy of the database opens no session and no link.
pub struct Store(pub PgPool);

impl Store {
    /// Counts an attempt by `who`, unless `limit` is already reached. Attempts by one `who`
    /// wait for each other, so none is let through before the others are counted.
    ///
    /// Attempts older than a day go, as the rows hold IP addresses and no limit looks back
    /// further.
    pub async fn allow(&self, who: &str, limit: Limit) -> Result<bool> {
        sqlx::query("DELETE FROM attempts WHERE at <= now() - $1")
            .bind(DAY)
            .execute(&self.0)
            .await?;
        let mut change = self.0.begin().await?;
        sqlx::query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))")
            .bind(who)
            .execute(&mut *change)
            .await?;
        let allowed = sqlx::query(
            "INSERT INTO attempts (who) SELECT $1
             WHERE (SELECT count(*) FROM attempts WHERE who = $1 AND at > now() - $2) < $3",
        )
        .bind(who)
        .bind(limit.within)
        .bind(limit.count)
        .execute(&mut *change)
        .await?
        .rows_affected();
        change.commit().await?;
        Ok(allowed == 1)
    }

    pub async fn has_room(&self, who: &str, limit: Limit) -> Result<bool> {
        sqlx::query_scalar("SELECT count(*) < $3 FROM attempts WHERE who = $1 AND at > now() - $2")
            .bind(who)
            .bind(limit.within)
            .bind(limit.count)
            .fetch_one(&self.0)
            .await
    }

    pub async fn forget(&self, who: &str) -> Result<()> {
        sqlx::query("DELETE FROM attempts WHERE who = $1")
            .bind(who)
            .execute(&self.0)
            .await?;
        Ok(())
    }

    pub async fn forget_latest(&self, who: &str) -> Result<()> {
        sqlx::query(
            "DELETE FROM attempts WHERE id = (SELECT max(id) FROM attempts WHERE who = $1)",
        )
        .bind(who)
        .execute(&self.0)
        .await?;
        Ok(())
    }

    pub async fn has_account(&self, email: &str) -> Result<bool> {
        sqlx::query_scalar("SELECT EXISTS (SELECT FROM accounts WHERE email = $1)")
            .bind(email)
            .fetch_one(&self.0)
            .await
    }

    /// The account of `email` and the hash of its password.
    pub async fn password(&self, email: &str) -> Result<Option<(i64, String)>> {
        sqlx::query_as("SELECT id, password FROM accounts WHERE email = $1")
            .bind(email)
            .fetch_optional(&self.0)
            .await
    }

    /// Gives `email` this password, and an account if it has none. Ends every session of
    /// the account and every other link to it.
    pub async fn set_password(&self, email: &str, hash: &str) -> Result<i64> {
        let mut change = self.0.begin().await?;
        let account = sqlx::query_scalar(
            "INSERT INTO accounts (email, password) VALUES ($1, $2)
             ON CONFLICT (email) DO UPDATE SET password = excluded.password
             RETURNING id",
        )
        .bind(email)
        .bind(hash)
        .fetch_one(&mut *change)
        .await?;
        sqlx::query("DELETE FROM sessions WHERE account = $1")
            .bind(account)
            .execute(&mut *change)
            .await?;
        sqlx::query("DELETE FROM links WHERE email = $1")
            .bind(email)
            .execute(&mut *change)
            .await?;
        change.commit().await?;
        Ok(account)
    }

    pub async fn add_link(&self, email: &str, life: Duration) -> Result<String> {
        sqlx::query("DELETE FROM links WHERE expires <= now()")
            .execute(&self.0)
            .await?;
        let token = new_token();
        sqlx::query("INSERT INTO links (token, email, expires) VALUES ($1, $2, now() + $3)")
            .bind(hashed(&token))
            .bind(email)
            .bind(life)
            .execute(&self.0)
            .await?;
        Ok(token)
    }

    /// The address a link was mailed to. The link is used up.
    pub async fn take_link(&self, token: &str) -> Result<Option<String>> {
        sqlx::query_scalar("DELETE FROM links WHERE token = $1 AND expires > now() RETURNING email")
            .bind(hashed(token))
            .fetch_optional(&self.0)
            .await
    }

    pub async fn add_session(&self, account: i64, life: Duration) -> Result<String> {
        sqlx::query("DELETE FROM sessions WHERE expires <= now()")
            .execute(&self.0)
            .await?;
        let token = new_token();
        sqlx::query("INSERT INTO sessions (token, account, expires) VALUES ($1, $2, now() + $3)")
            .bind(hashed(&token))
            .bind(account)
            .bind(life)
            .execute(&self.0)
            .await?;
        Ok(token)
    }

    /// The address of the account that a session belongs to.
    pub async fn session(&self, token: &str) -> Result<Option<String>> {
        sqlx::query_scalar(
            "SELECT email FROM sessions JOIN accounts ON accounts.id = account
             WHERE token = $1 AND expires > now()",
        )
        .bind(hashed(token))
        .fetch_optional(&self.0)
        .await
    }

    pub async fn end_session(&self, token: &str) -> Result<()> {
        sqlx::query("DELETE FROM sessions WHERE token = $1")
            .bind(hashed(token))
            .execute(&self.0)
            .await?;
        Ok(())
    }
}

fn new_token() -> String {
    let mut bytes = [0; 32];
    getrandom::fill(&mut bytes).expect("the system has no randomness");
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn hashed(token: &str) -> Vec<u8> {
    Sha256::digest(token).to_vec()
}
