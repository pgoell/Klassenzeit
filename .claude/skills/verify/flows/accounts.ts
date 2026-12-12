import { expect, mailedLink, note, page, until, url } from "../tools.ts";

export async function accounts(view: Bun.WebView) {
  const { fill, picture, shows, submit } = page(view);
  const email = `ada-${Date.now()}@example.com`;
  const open = (path: string) => view.navigate(new URL(path, url).href);
  const startPage = async (after: string) => {
    await until(`the start page after ${after}`, async () => (await view.evaluate<boolean>("!!document.querySelector('.avatar') && !document.querySelector('.popup') && location.pathname === '/'")) || undefined);
    note(`ok    ${after} ends on the start page, logged in and with no dialog`);
  };

  await picture("landing.png");
  await view.click(".hero .button");
  await shows(".popup h2", "Registrieren");
  await view.click(".popup .aside a");
  await shows(".popup h2", "Anmelden");
  await view.press("Escape");
  await until("Escape closes the dialog", async () => (await view.evaluate<boolean>("!document.querySelector('.popup') && location.pathname === '/'")) || undefined);
  note("ok    Escape closes the dialog and leaves the start page");
  await view.click("header .button");
  await shows(".popup h2", "Anmelden");
  await view.press("Escape");
  await until("focus is back on the link that opened the dialog", async () => (await view.evaluate<boolean>("document.activeElement?.matches('header .button')")) || undefined);
  note("ok    closing the dialog gives focus back to the link that opened it");

  await open("/signup");
  await fill("email", email);
  await picture("sign-up.png");
  await submit();
  await shows("[role=status]", `Wir haben einen Link an ${email} geschickt`);
  const link = await mailedLink(email, "Registrierung bei Klassenzeit");
  await view.navigate(link);
  await fill("password", "too short");
  await submit();
  await shows("[role=alert]", "mindestens 12 Zeichen");
  await fill("password", "correct horse battery");
  await submit();
  await shows(`.avatar[title="${email}"] + button`, "Abmelden");
  await view.navigate(url);
  await shows(`.avatar[title="${email}"] + button`, "Abmelden");

  await view.click(".avatar + button");
  await shows("header .button", "Anmelden");

  await open("/forgot");
  await fill("email", email);
  await submit();
  await shows("[role=status]", `Wenn es zu ${email} ein Konto gibt`);
  await view.navigate(await mailedLink(email, "Neues Passwort für"));
  await fill("password", "staple battery horse");
  await submit();
  await shows(`.avatar[title="${email}"] + button`, "Abmelden");
  await view.click(".avatar + button");
  await shows("header .button", "Anmelden");

  await view.navigate(link);
  await fill("password", "correct horse battery");
  await submit();
  await shows("[role=alert]", "Dieser Link wurde schon benutzt");

  await open("/login");
  await fill("email", email);
  await fill("password", "correct horse battery");
  await submit();
  await shows("[role=alert]", "Die E-Mail-Adresse oder das Passwort ist falsch.");
  await picture("wrong-password.png");
  await fill("password", "staple battery horse");
  await submit();
  await startPage("logging in");

  for (const path of ["/login", "/signup"]) {
    await open(path);
    await startPage(`${path} while logged in`);
  }
  await open("/forgot");
  await shows(".popup h2", "Passwort vergessen?");
  await shows(`.avatar[title="${email}"] + button`, "Abmelden");
  await picture("forgot-logged-in.png");
  await view.click(".popup .aside a");
  await startPage('"Zur Anmeldung" while logged in');
  await view.click(".avatar + button");
  await shows("header .button", "Anmelden");
  expect("dialogs after logging out", await view.evaluate("document.querySelectorAll('.popup').length"), 0);
}

export async function guessing() {
  const guess = async () =>
    (await fetch(new URL("/api/session", url), {
      method: "POST",
      headers: { "content-type": "application/json", "x-real-ip": "203.0.113.7" },
      body: JSON.stringify({ email: "nobody@example.com", password: "a wrong password" }),
    })).status;
  const answers = [];
  for (let n = 0; n < 21; n++) answers.push(await guess());
  expect("20 wrong passwords, then one more", `${new Set(answers.slice(0, 20)).size === 1 && answers[0]} ${answers[20]}`, "401 429");
}
