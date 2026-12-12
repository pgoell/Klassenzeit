# Accounts

People sign up with an email address and a password, and recover the password by mail.

## Sub-features

- `sign-up` mails a link that lets its owner choose a password, then logs them in.
- `recover` does the same for an address that has an account, and ends its old password and sessions.
- `log-in`, `log-out`.
- `limits` stop guessing and mail floods with 429, and sign-ups with 503 when the day's mails are used up.

## How to get to it (user POV)

- Open the landing page and click "Registrieren" or "Anmelden". Each opens a dialog. "Passwort vergessen?" is in the login dialog.
- `/signup`, `/login` and `/forgot` open the landing page with that dialog.
- For people who are logged in, `/signup` and `/login` lead to their start page at `/`. `/forgot` opens its dialog over that page: it is how they change their password.

## Driving it with drive.ts

Preconditions: none. Each run uses a new address and reads its mails from the mailbox's API.

- **Dialogs.** Click "Registrieren", then "Zur Anmeldung" in the dialog. Escape closes it and the address is `/` again. Focus goes back to the link that opened it.
- **Sign up.** Enter an address at `/signup`, open the mailed link, try a short password (refused), then a long one. The bar at the top shows a round pixel animal that names the address on hover, also after a reload.
- **Log out.** Click "Abmelden". The landing page is back.
- **Recover.** Enter the address at `/forgot`, open the new link, choose another password.
- **Used link.** Open the first link again. It is refused.
- **Log in.** The old password is refused, the new one works. The address is `/` again and no dialog is left.
- **Logged in.** Open `/login` and `/signup`: the start page shows, with no dialog, and the address becomes `/`. `/forgot` shows its dialog with the own pixel animal in the bar behind it, and "Zur Anmeldung" in it leads back to `/`. Logging out then opens no dialog.
- **Guessing.** 20 wrong passwords get 401, the next one 429.

## Gotchas

- Links live for an hour and work once. A new password ends every other link to the address.
- `/forgot` answers the same for an address without an account, but sends no mail.
- One address gets 3 links an hour. Without a proxy in front all clients share one limit of 10 links.
