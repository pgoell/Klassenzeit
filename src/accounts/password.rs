use std::error::Error;

use argon2::{Argon2, PasswordHasher, PasswordVerifier};
use tokio::{sync::Semaphore, task::spawn_blocking};

type Result<T> = std::result::Result<T, Box<dyn Error + Send + Sync>>;

/// One hash takes 19 MiB and a core, so a flood of logins waits here instead of taking
/// the memory of the machine.
const AT_ONCE: usize = 2;

/// Keeps a request from making the server hash megabytes.
const MAX_BYTES: usize = 1024;

/// Length is what makes a password hard to guess, so it is the only rule.
pub fn is_acceptable(password: &str) -> bool {
    password.chars().count() >= 12 && password.len() <= MAX_BYTES
}

pub struct Passwords {
    turns: Semaphore,
    /// Checked when there is no account, so that the answer takes as long.
    nobody: String,
}

impl Passwords {
    pub fn new() -> std::result::Result<Self, Box<dyn Error>> {
        let nobody = hash(b"nobody").map_err(|error| error.to_string())?;
        Ok(Self {
            turns: Semaphore::new(AT_ONCE),
            nobody,
        })
    }

    pub async fn hash(&self, password: String) -> Result<String> {
        let _turn = self.turns.acquire().await?;
        spawn_blocking(move || hash(password.as_bytes())).await?
    }

    /// Whether `password` is the one behind `hash`. Never true without a hash.
    pub async fn verify(&self, password: String, hash: Option<String>) -> Result<bool> {
        let _turn = self.turns.acquire().await?;
        let known = hash.is_some();
        let hash = hash.unwrap_or_else(|| self.nobody.clone());
        let right = spawn_blocking(move || {
            password.len() <= MAX_BYTES
                && Argon2::default()
                    .verify_password(password.as_bytes(), hash.as_str())
                    .is_ok()
        })
        .await?;
        Ok(known && right)
    }
}

fn hash(password: &[u8]) -> Result<String> {
    Ok(Argon2::default().hash_password(password)?.to_string())
}
