# Verification record

## Recorded production run

[Watch the recorded production run on YouTube](https://youtu.be/cnRK2RYgP9g)

The project team reports completing and recording the Desk B wristband scenario for its DoraHacks submission using two smartphones. The requester used Telegram on one phone. The coordinator opened the G2 browser preview on the other. Both used the live ClosedLoop backend.

| Step | What the team verified |
| --- | --- |
| Request | The volunteer sent a Telegram voice note asking for wristbands and replied to the note with `/tag`. The transcribed request appeared as a ticket in the G2 browser preview. |
| Claim | The coordinator said **“I’ll handle this.”** The Telegram group received an update identifying who was handling the request. |
| Handoff | The coordinator said **“Mark complete.”** The ticket entered **Awaiting confirmation**. |
| Receipt | The original requester tapped **Yes, I got help** in Telegram. The ticket reached **Resolved**, with the claim, handoff and confirmation recorded in its history. |

This run verifies that the team can identify the person responsible and that the requester controls the final confirmation. Voice input in this recording came from a phone microphone. Field adoption, recognition accuracy in a noisy venue and performance on physical glasses remain open questions.

## Other verification evidence

| Surface | Evidence |
| --- | --- |
| Earlier production test | On 24 November 2026, one account exercised both roles in a second Telegram group. The web inbox displayed **Resolved** and all four timestamps. |
| Browser voice navigation | An earlier phone walkthrough showed tagged Telegram voice note #4 in the browser preview and navigation by voice. |
| Groq transcription check | A separate deployment check sent five synthesized English clips through the configured Groq service. Claim, next, previous, status and completion each returned the expected command. A silent clip returned no action. |
| Browser automation | Chromium checks the interface at three widths. The desktop scenario exercises claim and handoff with simulated requester confirmation. In the [run for commit `e68c360`](https://github.com/ntfound-dev/ClosedLoop/actions/runs/46205874645), the browser UI step failed. An [earlier run](https://github.com/ntfound-dev/ClosedLoop/actions/runs/46205473862) passed. |
| Even Hub simulator | The simulator job passed in the run for `e68c360`. It sends touchpad taps to claim and finish a local practice ticket, then checks the resolved card after simulated requester confirmation. |
| Access and voice tests | Automated checks cover single-use pairing codes, group-scoped access, admin revocation, session reopening, command matching, PCM-to-WAV framing and ownership of tagged notes. Browser CI uses simulated audio and API responses. OpenAI and Anthropic adapter tests use simulated responses. |

## Pending verification

- Run the same Telegram request end to end on physical Even G2 glasses. Check the display, touchpad, glasses microphone and final status after the requester confirms.
- Exercise the Even Hub simulator against a live Telegram group with separate requester and coordinator roles.
- Verify live calls through the optional OpenAI and Anthropic intent providers.

[Recorded demo sequence](demo.md) · [Telegram setup](telegram.md) · [G2 setup](g2.md)
