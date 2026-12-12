# Times

When the half-year runs, and when its lessons begin and end. Teachers and classes build on it.

## Sub-features

- `suggestion` fills the page of a school that has no times yet with the half-year of today and six lessons.
- `save-times` saves the dates and all lessons together.

## How to get to it (user POV)

- Open a school and click "Zeiten" in the bar at the top, or open `/schools/1/times`.

## Driving it with drive.ts

Preconditions: a school with a planner, see [Schools](./schools.md).

- **Suggestion.** Open the page. It says that this is a suggestion, and shows six lessons from Monday to Friday.
- **Change.** Click "Stunde hinzufügen". The seventh lesson starts when the sixth ends. Click its field below "Fr": it shows a cross.
- **Save.** Click "Speichern". The page says "Gespeichert". Reload: everything is there.
- **Proof.** `times.png` and `times-phone.png`.

## Gotchas

- Chrome without a display writes times as `08:00 AM`. With a German system it writes `08:00`.
- A lesson with no day is not saved.
