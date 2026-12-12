use std::{
    path::PathBuf,
    sync::{Arc, Mutex},
    time::Duration,
};

use axum::{
    Router,
    body::{Body, to_bytes},
    http::{Method, Request, StatusCode, header},
};
use klassenzeit::Config;
use mailparse::MailHeaderMap;
use serde_json::Value;
use sqlx::PgPool;
use tokio::{
    io::{AsyncBufReadExt, AsyncWriteExt, BufReader},
    net::{TcpListener, TcpStream},
};
use tower::ServiceExt;

pub struct World {
    app: Router,
    pub db: PgPool,
    mails: Arc<Mutex<Vec<String>>>,
}

pub struct Answer {
    pub status: StatusCode,
    pub body: String,
    /// The whole `Set-Cookie` header.
    pub cookie: Option<String>,
}

impl World {
    pub async fn new(db: PgPool) -> Self {
        let smtp = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let config = Config {
            web: PathBuf::from(env!("CARGO_TARGET_TMPDIR")),
            database: db.clone(),
            url: "https://klassenzeit.test".into(),
            smtp: format!("smtp://{}", smtp.local_addr().unwrap()),
            mail_from: "Klassenzeit <noreply@klassenzeit.test>".into(),
            admin: " Admin@example.com".into(),
        };
        let mails = Arc::default();
        tokio::spawn(receive_mails(smtp, Arc::clone(&mails)));
        Self {
            app: klassenzeit::app(&config).await.unwrap(),
            db,
            mails,
        }
    }

    pub async fn send(
        &self,
        method: Method,
        path: &str,
        body: Value,
        headers: &[(&str, &str)],
    ) -> Answer {
        let mut request = Request::builder()
            .method(method)
            .uri(path)
            .header(header::CONTENT_TYPE, "application/json");
        for (name, value) in headers {
            request = request.header(*name, *value);
        }
        let request = request.body(Body::from(body.to_string())).unwrap();
        let response = self.app.clone().oneshot(request).await.unwrap();
        let cookie = response
            .headers()
            .get(header::SET_COOKIE)
            .map(|value| value.to_str().unwrap().into());
        let status = response.status();
        let body = to_bytes(response.into_body(), usize::MAX).await.unwrap();
        Answer {
            status,
            body: String::from_utf8(body.to_vec()).unwrap(),
            cookie,
        }
    }

    /// Waits until this many mails have come in since the start.
    pub async fn mails(&self, count: usize) -> Vec<String> {
        tokio::time::timeout(Duration::from_secs(10), async {
            loop {
                let mails = self.mails.lock().unwrap().clone();
                if mails.len() >= count {
                    return mails;
                }
                tokio::time::sleep(Duration::from_millis(5)).await;
            }
        })
        .await
        .expect("a mail is missing")
    }
}

pub async fn at_once<F: Future>(all: impl Iterator<Item = F>) -> Vec<F::Output> {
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

pub fn token(mail: &str) -> String {
    let (_, token) = mail
        .split_once("https://klassenzeit.test/password#")
        .expect("no link in the mail");
    token.lines().next().unwrap().to_owned()
}

/// The mail as its reader sees it, without the encodings on the way.
fn as_read(mail: &str) -> String {
    let mail = mailparse::parse_mail(mail.as_bytes()).unwrap();
    let header = |name| mail.headers.get_first_value(name).unwrap();
    let body = mail.get_body().unwrap();
    format!(
        "To: {}\nSubject: {}\n\n{body}",
        header("To"),
        header("Subject")
    )
}

async fn receive_mails(smtp: TcpListener, mails: Arc<Mutex<Vec<String>>>) {
    while let Ok((stream, _)) = smtp.accept().await {
        tokio::spawn(receive_from(stream, Arc::clone(&mails)));
    }
}

async fn receive_from(mut stream: TcpStream, mails: Arc<Mutex<Vec<String>>>) {
    let (read, mut write) = stream.split();
    let mut lines = BufReader::new(read).lines();
    write.write_all(b"220 test\r\n").await.unwrap();
    while let Ok(Some(line)) = lines.next_line().await {
        let answer: &[u8] = match line.split(' ').next() {
            Some("DATA") => {
                write.write_all(b"354 go on\r\n").await.unwrap();
                let mut mail = String::new();
                while let Some(line) = lines.next_line().await.unwrap().filter(|line| line != ".") {
                    mail += &line;
                    mail += "\n";
                }
                mails.lock().unwrap().push(as_read(&mail));
                b"250 ok\r\n"
            }
            _ => b"250 ok\r\n",
        };
        if write.write_all(answer).await.is_err() {
            break;
        }
    }
}
