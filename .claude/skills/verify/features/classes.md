# Classes and Stundentafeln

A Stundentafel says how many hours of each subject some grades have. Each class has one, and may have a room and Klassenlehrkräfte.

## Sub-features

- `curricula` adds, changes and deletes a Stundentafel, and adds up its hours.
- `classes` adds, changes and deletes a class.
- `needed` keeps a subject, a room or a Stundentafel that something else still needs.

## How to get to it (user POV)

- Open a school and click "Stundentafeln" or "Klassen" in the bar at the top, or open `/schools/1/curricula` or `/schools/1/classes`.

## Driving it with drive.ts

Preconditions: a school with [subjects](./subjects.md), [times](./times.md), [teachers](./teachers.md) and [rooms](./rooms.md).

- **Order.** Open "Klassen" before there is a Stundentafel. The page links to the Stundentafeln.
- **Stundentafel.** Add one for grades 3 and 4 with "6,5" hours of Deutsch. The sum follows what is typed.
- **Class.** Add "3a". The only Stundentafel is chosen already. Choose a room and a teacher. Add "3b" on the same Stundentafel with per-class overrides: Musik 0 and Sport 3. The list shows the adjusted hours and marks "3b" as angepasst.
- **Needed.** Try to delete the room of the class. The panel says why it stays.
- **Proof.** `curricula.png` and `classes.png`, each also with `-phone`.

## Gotchas

- A subject with no hours is not part of a Stundentafel.
- The hours are not compared with what the state asks for.
