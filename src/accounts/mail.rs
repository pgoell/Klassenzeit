use std::{error::Error, str::FromStr};

use lettre::{
    Address, AsyncSmtpTransport, AsyncTransport, Message, Tokio1Executor,
    message::{Mailbox, header::ContentType},
};

pub struct Mailer {
    transport: AsyncSmtpTransport<Tokio1Executor>,
    from: Mailbox,
}

impl Mailer {
    pub fn new(smtp: &str, from: &str) -> Result<Self, Box<dyn Error>> {
        Ok(Self {
            transport: AsyncSmtpTransport::<Tokio1Executor>::from_url(smtp)?.build(),
            from: from.parse()?,
        })
    }

    pub async fn send_link(
        &self,
        email: &str,
        link: &str,
        has_account: bool,
    ) -> Result<(), Box<dyn Error + Send + Sync>> {
        let (subject, lead) = if has_account {
            (
                "Neues Passwort für Klassenzeit",
                "Öffnen Sie diesen Link, um ein neues Passwort für Ihr Konto bei Klassenzeit zu wählen:",
            )
        } else {
            (
                "Registrierung bei Klassenzeit abschließen",
                "Öffnen Sie diesen Link, um ein Passwort zu wählen und Ihre Registrierung bei Klassenzeit abzuschließen:",
            )
        };
        let message = Message::builder()
            .from(self.from.clone())
            .to(Mailbox::new(None, email.parse()?))
            .subject(subject)
            .header(ContentType::TEXT_PLAIN)
            .body(format!(
                "{lead}\n\n{link}\n\n\
                 Der Link funktioniert einmal und gilt eine Stunde.\n\
                 Haben Sie ihn nicht angefordert? Dann ignorieren Sie diese Mail, \
                 und es ändert sich nichts.\n"
            ))?;
        self.transport.send(message).await?;
        Ok(())
    }
}

/// The address as accounts are stored under it, or nothing when it is no address.
pub fn address(typed: &str) -> Option<String> {
    let email = typed.trim().to_lowercase();
    (email.len() <= 254 && Address::from_str(&email).is_ok()).then_some(email)
}

/// The same for every spelling that large providers deliver to one mailbox: they ignore
/// dots and what follows a `+`. For limits only, as other providers tell them apart.
pub fn mailbox(email: &str) -> String {
    let (local, domain) = email.rsplit_once('@').unwrap_or((email, ""));
    let local = local.split('+').next().unwrap_or(local).replace('.', "");
    format!("{local}@{domain}")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn spellings_of_one_mailbox_share_a_limit() {
        assert_eq!(mailbox("a.da+x@example.com"), mailbox("ada@example.com"));
        assert_ne!(mailbox("ada@example.com"), mailbox("ada@example.org"));
    }

    #[test]
    fn an_address_that_would_add_a_header_is_refused() {
        assert_eq!(
            address(" Ada@Example.com ").as_deref(),
            Some("ada@example.com")
        );
        assert_eq!(address("ada@example.com\r\nBcc: bob@example.com"), None);
        assert_eq!(address("ada@example.com, bob@example.com"), None);
    }
}
