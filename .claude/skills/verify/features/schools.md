# Schools

The start page of people who are logged in shows their school. The admin sees all schools, creates them and says who plans for them.

## Sub-features

- `create-school` takes a name and a state.
- `edit-school` changes the name and the state, on the page of the school.
- `delete-school` deletes a school and everything in it, after a second click.
- `planners` adds an account by its address, or removes it.
- `own-school` shows planners their schools. The name leads to the [page of the school](./subjects.md).
- `no-school` tells everyone else that their account belongs to no school.

## How to get to it (user POV)

- Log in. The admin is the account whose address is `KLASSENZEIT_ADMIN`: `admin@example.com` in development. It signs up like any other.

## Driving it with drive.ts

Preconditions: none. Each run makes its own admin and planner, see [Accounts](./accounts.md).

- **Create.** As the admin, send the form empty: it asks for the name. Then create "Lindenschule" in Hessen. It shows above the form.
- **Unknown planner.** Add an address without an account. The page says that the person has to register first.
- **No school.** Sign up with that address. The start page says that the account belongs to no school.
- **Add.** As the admin, add the address again. It shows under the school.
- **Own school.** As the planner, the start page shows the school and no form.
- **Remove.** As the admin, click "Entfernen". Nobody plans for the school any more.
- **Edit.** As the admin, open the school and click "Schule bearbeiten". Enter another name: the heading shows it.
- **Delete.** Click "Schule löschen". "Behalten" leaves everything as it is. "Endgültig löschen" leads to the start page, where the school is gone.
- **Proof.** `edit-school.png`, `delete-school.png`, `admin.png`, `planner.png` and `no-school.png`, each also with `-phone`.

## Gotchas

- Deleting a school deletes its subjects too. The accounts of its planners stay.
