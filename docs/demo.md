# Hackathon walkthrough

## Recorded demonstration

[Watch the recorded production run on YouTube](https://youtu.be/cnRK2RYgP9g)

The team used two smartphones, a Telegram group and the production ClosedLoop backend for the DoraHacks recording. The volunteer used Telegram on one phone. The coordinator used the G2 browser preview on the other.

| In the recording | Result |
| --- | --- |
| The volunteer sends a voice note asking for wristbands at Desk B and replies to it with `/tag`. | ClosedLoop transcribes the note and creates a ticket. |
| The coordinator says **“I’ll handle this.”** | The coordinator claims the ticket and the Telegram group can see who is bringing help. |
| The coordinator says **“Mark complete.”** | The ticket waits for confirmation from the volunteer. |
| The volunteer taps **Yes, I got help** in Telegram. | The ticket reaches **Resolved** and the handoff appears in its history. |

[Verification record and hardware test status](verification.md)

## Hackathon scope and build history

The G2 interaction is designed for a moderator who is on their feet: read one member's request and tap to claim it. That tap updates the ticket’s status message in the same Telegram group so other moderators can see who is handling it. Keep ClosedLoop open on G2 during the demo. The bot reads updates directly from Telegram's Bot API. It does not read phone notifications or display alerts over another G2 app.

A ClosedLoop web UI and practice prototype already existed at the official kickoff (23 November 2026, 16:00 WITA). Vercel records a production deployment created that morning at 10:29 WITA. Later that day, the application source and GitHub Actions workflow were pushed to this repository, and the Playwright runner was fixed. The project uses the existing Even Hub SDK, Telegram Bot API, SQLite and sql.js.

Track: **Messaging & News** at the [Heads Up hackathon](https://dorahacks.io/hackathon/even-realities/detail).
