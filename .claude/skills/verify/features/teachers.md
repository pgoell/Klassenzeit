# Teachers

The teachers of a school, with their Kürzel, hours and subjects, and the lessons in which they are away.

## Sub-features

- `times-first` sends a school without lesson times to that page.
- `teachers` adds, changes and deletes a teacher in a panel beside the list.

## How to get to it (user POV)

- Open a school and click "Lehrkräfte" in the bar at the top, or open `/schools/1/teachers`.

## Driving it with drive.ts

Preconditions: a school with [subjects](./subjects.md) and [times](./times.md).

- **Missing.** Click "Lehrkraft hinzufügen", then "Hinzufügen". The panel says what is missing.
- **Add.** Type a name and hours such as "13,5", choose a subject and click "Hinzufügen". The Kürzel is filled in from the name.
- **Away.** Click the teacher, then the lessons 5 to 7 on Tuesday, and save. The list says "Di ab 5. Std."
- **Kürzel twice.** Give a teacher the Kürzel of another one. The panel says who has it.
- **Delete.** Click "Löschen" twice.
- **Proof.** `teachers.png` and `teachers-phone.png`, beside `design/teachers.html`.

## Gotchas

- The page asks for made-up names until schools can sign a contract about their data.
- Two lessons with the same number on different weekdays share a row.
