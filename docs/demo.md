# Hackathon walkthrough

## What to show in the submission video

Use the Even Hub simulator or a paired G2 and a consenting test group with fictional request text. Keep the G2 display and the original Telegram thread visible side by side.

| Time | Action and visible result |
| --- | --- |
| 0:00–0:30 | A volunteer asks for wristbands at desk B in Telegram. Show their request appearing as a single card on G2. |
| 0:30–1:00 | Hold the touchpad, say **“I’ll handle this”**, then release. A single tap also claims the card. Show the claimant’s name on the original bot reply. |
| 1:00–1:45 | Deliver the wristbands to desk B and tap to mark the work complete on G2. Show the card waiting for the requester's confirmation. |
| 1:45–2:15 | The requester selects **Yes, I got help** in Telegram. Show the card changing to **Resolved** on G2. |

## Hackathon scope and build history

The G2 interaction is designed for a moderator who is on their feet: read one member's request and tap to claim it. That tap updates the ticket’s status message in the same Telegram group so other moderators can see who is handling it. Keep ClosedLoop open on G2 during the demo. The bot reads updates directly from Telegram's Bot API. It does not read phone notifications or display alerts over another G2 app.

A ClosedLoop web UI and practice prototype already existed at the official kickoff (23 November 2026, 16:00 WITA). Vercel records a production deployment created that morning at 10:29 WITA. Later that day, the application source and GitHub Actions workflow were pushed to this repository, and the Playwright runner was fixed. The project uses the existing Even Hub SDK, Telegram Bot API, SQLite and sql.js.

Track: **Messaging & News** at the [Heads Up hackathon](https://dorahacks.io/hackathon/even-realities/detail).
