use std::{env, error::Error, path::PathBuf};

use tokio::{
    net::TcpListener,
    signal::unix::{SignalKind, signal},
};

#[tokio::main]
async fn main() -> Result<(), Box<dyn Error>> {
    let addr = env::var("KLASSENZEIT_ADDR").unwrap_or_else(|_| "127.0.0.1:3000".into());
    let web = PathBuf::from(env::var("KLASSENZEIT_WEB").unwrap_or_else(|_| "frontend/dist".into()));
    let mut terminate = signal(SignalKind::terminate())?;

    let listener = TcpListener::bind(&addr).await?;
    println!("klassenzeit listens on http://{}", listener.local_addr()?);
    axum::serve(listener, klassenzeit::app(&web))
        .with_graceful_shutdown(async move {
            terminate.recv().await;
        })
        .await?;
    Ok(())
}
