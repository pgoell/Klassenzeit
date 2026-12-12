# Schools

The start page of people who are logged in shows their school. The admin sees all schools, creates them and says who plans for them.

## Sub-features

- `create-school` takes a name and a state.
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
- **Proof.** `admin.png`, `planner.png` and `no-school.png`, each also with `-phone`.

## Gotchas

- A school cannot be renamed or deleted in the app yet.
