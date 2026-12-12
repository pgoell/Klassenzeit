# Subjects

A school has a page of its own. The people who plan for it, and the admin, keep its subjects there.

## Sub-features

- `school-page` shows the name and the state of the school.
- `subjects` adds a subject, renames it or deletes it. They stand in alphabetical order.
- `foreign-school` tells everyone else that there is no such school or that it is not theirs.

## How to get to it (user POV)

- Log in and click the name of the school on the start page.
- Open `/schools/` with the number of the school. Without a login this shows the landing page.

## Driving it with drive.ts

Preconditions: a school with a planner, see [Schools](./schools.md). Both the admin and the planner go through all of it.

- **Add.** Type a name and press Enter. It shows in the list, the input is empty and keeps the focus, so the next name can follow at once, also before the server has answered.
- **Twice.** Add a name that is there. The page says "Dieses Fach gibt es schon."
- **Rename.** Click "Umbenennen". The input in the row has the focus. Enter a new name: the list shows it, and the button has the focus again.
- **Delete.** Click "Löschen". The subject is gone, without a question.
- **Foreign school.** Open the same address with an account that plans for no school.
- **Proof.** `subjects-admin.png`, `subjects-planner.png`, `rename-admin.png` and `rename-planner.png`, each also with `-phone`.

## Gotchas

- "Deutsch" and "deutsch" are two subjects.
