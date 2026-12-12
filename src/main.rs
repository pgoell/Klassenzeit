use std::{env, error::Error};

use klassenzeit::Config;
use sqlx::PgPool;
use tokio::{
    net::TcpListener,
    signal::unix::{SignalKind, signal},
};

fn setting(name: &str) -> Result<String, String> {
    env::var(name).map_err(|error| format!("{name}: {error}"))
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let config = Config {
        web: setting("KLASSENZEIT_WEB")?.into(),
        database: PgPool::connect(&setting("DATABASE_URL")?).await?,
        url: setting("KLASSENZEIT_URL")?,
        smtp: setting("KLASSENZEIT_SMTP")?,
        mail_from: setting("KLASSENZEIT_MAIL_FROM")?,
        admin: setting("KLASSENZEIT_ADMIN")?,
    };
    let app = klassenzeit::app(&config).await?;
    let mut terminate = signal(SignalKind::terminate())?;

    let listener = TcpListener::bind(setting("KLASSENZEIT_ADDR")?).await?;
    println!("klassenzeit listens on http://{}", listener.local_addr()?);
    axum::serve(listener, app)
        .with_graceful_shutdown(async move {
            terminate.recv().await;
        })
        .await?;
    Ok(())
}
