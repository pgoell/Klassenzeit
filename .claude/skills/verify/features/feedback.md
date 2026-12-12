# Feedback

Planners write or say what does not fit. The admin reads and plays it.

## Sub-features

- `give-feedback` opens a dialog from the bar of a school, with a text field and a recording.
- `read-feedback` lists everything for the admin, the latest first, and deletes it.

## How to get to it (user POV)

- Open a school and click "Feedback" in the bar at the top.
- As the admin, click "Feedback" on the start page, or open `/feedback`.

## Driving it with drive.ts

Preconditions: a school with a planner, see [Schools](./schools.md). Chrome runs with a fake microphone that beeps.

- **Nothing.** Send an empty form. The dialog asks for words or a recording.
- **Write and record.** Type something, click "Sprachnachricht aufnehmen" and wait a second.
- **Close.** Press Escape. Open the dialog again: the words and the recording are still there.
- **Send.** Click "Abschicken". The dialog says thank you.
- **Read.** As the admin, find the words, the address and the school. Click "Anhören": the recording plays.
- **Delete.** Click "Löschen". It is gone, without a question.
- **Proof.** `feedback-recording.png`, `feedback-recorded.png` and `feedback-admin.png`, each also with `-phone`.

## Gotchas

- A browser gives the microphone only to `https` pages and to `127.0.0.1`.
- The start page of a planner has no button, as feedback belongs to a school.
