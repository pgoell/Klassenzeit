# Legal pages

Two pages in German say who runs the site and what happens to personal data. Nobody needs an account to read them.

## Sub-features

- `legal-impressum` names who runs the site and how to reach them.
- `legal-datenschutz` says what the app stores, why, for how long and who else gets it.
- `legal-links` lead to both from every page and every dialog.

## How to get to it (user POV)

- Click "Impressum" or "Datenschutz" at the bottom of any page, or at the bottom of a dialog.
- Open `/impressum` or `/datenschutz`.

## Driving it with drive.ts

Preconditions: none, the pages need no account.

- **Links.** On `/`, `/password` and an unknown path click each link in the footer. On `/login`, `/signup` and `/forgot` click it in the dialog. The page opens at its top, with its own title.
- **Width.** At 1280 and 360 pixels nothing is wider than the window.
- **Claims.** Without a login there is no cookie and no local or session storage, and everything loads from the app's own address.

## Gotchas

- An open dialog covers the footer, so the dialog has links of its own.
- The privacy notice describes `migrations/`, `src/accounts.rs` and the deployment in `server-infra`. A change to what is stored, for how long or who gets it needs a change to the text.
