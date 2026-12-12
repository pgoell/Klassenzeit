# Schools

The start page of people who are logged in shows their school. The admin sees all schools, creates them and says who plans for them.

## Sub-features

- `create-school` takes a name and a state.
- `edit-school` changes them.
- `delete-school` deletes a school and everything in it, after a second click.
- `planners` adds an account by its address, or removes it.
- `own-school` shows planners their schools. The name leads to the [page of the school](./subjects.md).
- `no-school` tells everyone else that their account belongs to no school.

## How to get to it (user POV)

- Log in. The admin is the account whose address is `KLASSENZEIT_ADMIN`: `admin@example.com` in development. It signs up like any other.

## Driving it with drive.ts

Preconditions: none. Each run makes its own admin and planner, see [Accounts](./accounts.md).

- **Create.** As the admin, click "Schule anlegen" and send the form empty: it asks for the name. Then create "Lindenschule" in Hessen. It shows in the list.
- **Unknown planner.** Click "Bearbeiten" in its row. In the panel add an address without an account. The panel says that the person has to register first.
- **No school.** Sign up with that address. The start page says that the account belongs to no school.
- **Add.** As the admin, add the address again. It shows in the panel and in the row.
- **Own school.** As the planner, the start page lists the school, with no button and no form.
- **Remove.** As the admin, click "×" beside the address. Nobody plans for the school any more.
- **Edit.** Save another name in the panel. The list shows it.
- **Delete.** Click "Schule löschen", then "Endgültig löschen". The list is empty again.
- **Proof.** `admin.png`, `planner.png`, `no-school.png` and `delete-school.png`, each also with `-phone`.

## Gotchas

- Deleting a school deletes its subjects too. The accounts of its planners stay.
