# Subjects

A school has a page of its own. The people who plan for it, and the admin, keep its subjects there.

## Sub-features

- `school-page` names the school in the bar at the top.
- `subjects` adds a subject, renames it or deletes it. They stand in alphabetical order.
- `foreign-school` tells everyone else that there is no such school or that it is not theirs.

## How to get to it (user POV)

- Log in and click the name of the school on the start page.
- Open `/schools/` with the number of the school. Without a login this shows the landing page.

## Driving it with drive.ts

Preconditions: a school with a planner, see [Schools](./schools.md). Both the admin and the planner go through all of it.

- **Add.** Click "Fach hinzufügen". A panel opens beside the list, above it on a phone, with the focus in "Name". Type a name and press Enter, then the next one at once. All of them show in the list, each in its colour.
- **Twice.** Add a name that is there. The panel says "Dieses Fach gibt es schon."
- **Rename.** Click a subject. Its panel opens with the focus in "Name". Save another name: the list shows it, the panel closes and the row has the focus.
- **Delete.** Click a subject, then "Fach löschen". The panel asks, because teachers and rooms may have it. Click "Löschen": it is gone.
- **Foreign school.** Open the same address with an account that plans for no school.
- **Proof.** `subjects-admin.png`, `subjects-planner.png`, `rename-admin.png` and `rename-planner.png`, each also with `-phone`.

## Gotchas

- "Deutsch" and "deutsch" are two subjects.
