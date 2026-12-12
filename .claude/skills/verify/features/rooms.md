# Rooms

The rooms of a school, how many classes fit in at once and which subjects they are made for.

## Sub-features

- `rooms` adds, changes and deletes a room in a panel beside the list.

## How to get to it (user POV)

- Open a school and click "Räume" in the bar at the top, or open `/schools/1/rooms`.

## Driving it with drive.ts

Preconditions: a school with [subjects](./subjects.md).

- **Classroom.** Add "204" and leave the rest as it is. It holds one class.
- **Gym.** Add "Turnhalle" for three classes and choose a subject.
- **Twice.** Give a room the name of another one. The panel says so.
- **Proof.** `rooms.png` and `rooms-phone.png`.

## Gotchas

- A place away from the school, such as a pool, has no travel time yet.
