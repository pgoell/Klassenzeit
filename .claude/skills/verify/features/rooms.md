# Rooms

The rooms of a school, how many classes fit in at once, which subjects they are made for and when they are free.

## Sub-features

- `rooms` adds, changes and deletes a room in a panel beside the list.

## How to get to it (user POV)

- Open a school and click "Räume" in the bar at the top, or open `/schools/1/rooms`.

## Driving it with drive.ts

Preconditions: a school with [subjects](./subjects.md) and [times](./times.md).

- **Classroom.** Add "204" and leave the rest as it is. It holds one class.
- **Gym.** Add "Turnhalle" for three classes and choose a subject.
- **Twice.** Give a room the name of another one. The panel says so.
- **Pool.** Add "Schwimmbad", choose "Nur in bestimmten Stunden" and tap the lessons 3 and 4 on Tuesday. The list says "Di 3., 4. Std."
- **Proof.** `rooms.png` and `pool.png`, and both with `-phone`.

## Gotchas

- "Verfügbar" shows only once the school has times.
- A room limited to no lesson is never free, and the list says "nie".
- A place away from the school, such as a pool, has no travel time yet.
