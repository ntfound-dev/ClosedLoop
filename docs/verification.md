# Verification record

## Verification status

| Surface | What has been checked |
| --- | --- |
| Production Telegram and web inbox | On 24 November 2026, a second group recorded a real request, claimed it, marked it complete and confirmed it through Telegram. The web inbox displayed **Resolved** and all four timestamps. One account exercised both roles in this manual run. |
| Desktop inbox | Chromium exercises claim and completion at 1440 px and observes the automatic refresh after simulated requester confirmation. |
| Even Hub simulator | Automated tests send two touchpad taps to claim and finish a practice ticket, then verify the resolved card after simulated requester confirmation. |
| G2 pairing and sessions | Automated tests cover single-use codes, group-scoped access, loss of admin rights and reopening the G2 client in the same browser profile. |
| Physical Even G2 | The installable package is available. An end-to-end run with a live Telegram ticket and taps on physical glasses is still pending. |

[Passing browser and simulator checks](https://github.com/ntfound-dev/ClosedLoop/actions/runs/45649209852)

The simulator check uses a local practice ticket. The Telegram delivery test uses two simulated identities. A recorded live run with two people and the production-connected simulator remains pending.

Voice tests exercise command matching, WAV framing and tagged-note ticket ownership using a test transcript. The operator’s phone walkthrough showed tagged Telegram voice note #4 in the browser preview and navigation by voice. Browser CI uses simulated audio and API responses. OpenAI and Anthropic adapter tests use simulated responses. Live calls to those two providers and a voice run on physical G2 remain unverified.
