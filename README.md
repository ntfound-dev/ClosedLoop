# ClosedLoop

ClosedLoop gives Telegram group admins a queue of requests that need a response. A member marks a message, an admin takes responsibility, and the member confirms when the work is done. A coordinator wearing Even G2 can read the request and tell the group they are handling it by tapping the touchpad or holding it and saying **“I’ll handle this.”**

[Add the Telegram bot](https://t.me/ClosedLoopDemo_bot?startgroup=setup) · [Open the admin inbox](https://closedloop-two.vercel.app)

## Watch the demo

[![Watch ClosedLoop claim a Telegram request by voice in the G2 browser preview](docs/media/closedloop-demo.jpg)](https://youtu.be/cnRK2RYgP9g)

[Watch the two-phone demo on YouTube](https://youtu.be/cnRK2RYgP9g)

## Try it in your group

1. As a group member, send `/req@ClosedLoopDemo_bot Desk B needs more wristbands.`
2. As an admin, select **I’ll handle this** in Telegram, the inbox or on G2. The bot updates its reply with your name so the desk knows who is coming.
3. Deliver the wristbands and select **Ask for confirmation**. The member taps **Yes, I got help** and the request becomes **Resolved**.

Send `/help` for examples and `/mine` for a private list of your active requests in this group. If help has not arrived, choose **Still need help** to return the same ticket to its handler.

Use two accounts to experience both roles. Each group has its own inbox. [Group setup and admin access](docs/telegram.md)

Group admins can use `/credits` to check the shared balance. Each group starts with 50 requests and can add 1,000 for 50 Telegram Stars. [Group credit guide](docs/telegram.md#shared-group-credits)

## Tap or speak

On Even G2, hold the touchpad, speak, then release. In the web inbox, select **Use microphone**, wait for **Listening**, speak, then select **Stop and send**. Try **“Ticket status”**, **“Next ticket”** or **“Previous ticket”** to browse. Say **“I’ll handle this”** to take an open request or **“Mark complete”** to ask the requester to confirm in Telegram.

Groq Whisper transcribes English speech. For unfamiliar wording, the server can use Groq (default), OpenAI GPT or Anthropic Claude to interpret navigation and status requests. [AI provider setup](docs/operations.md#voice-intent-provider)

Members can reply `/tag` to [their own Telegram voice note](docs/telegram.md#turn-a-voice-note-into-a-request). Admins can also tag another member’s message or [speak a ticket action on G2](docs/g2.md#speak-a-moderator-action) when server transcription is configured.

## How ClosedLoop works

```mermaid
flowchart TD
    TG["Telegram group"] -->|Requests and confirmations| API["ClosedLoop on Vercel"]
    API -->|Updates the ticket reply| TG
    G2["Admin on Even G2 or web"] -->|Claim or mark complete| API
    API -->|Ticket cards| G2
    API <-->|Read and save group tickets| DB["Private Vercel Blob storage"]
```

[Production architecture and ticket lifecycle](docs/architecture.md)

## Verification

The team recorded a live two-phone demo. A volunteer tagged a Telegram voice note with `/tag`. A coordinator claimed the resulting ticket by voice in the G2 browser preview, then said **“Mark complete.”** The ticket reached **Resolved** when the volunteer tapped **Yes, I got help** in Telegram. Touchpad interactions have been exercised in the Even Hub simulator. Physical Even G2 testing is pending. [Verification record](docs/verification.md) · [CI results](https://github.com/ntfound-dev/ClosedLoop/actions)

## Documentation

| I want to… | Guide |
| --- | --- |
| Understand the use case, buyer and credit pricing | [Product and business model](docs/product.md) |
| Install the bot and open my group's inbox | [Telegram guide](docs/telegram.md) |
| Pair Even G2 or try the simulator | [G2 guide](docs/g2.md) |
| Follow a ticket through the backend and storage | [System architecture](docs/architecture.md) |
| Run locally or configure production | [Development and hosting](docs/operations.md) |
| Review security findings, fixes and remaining risks | [Security audit](docs/security-audit.md) |
| Review test evidence and hardware limitations | [Verification](docs/verification.md) |
| See what the submitted demo covers | [Demo and build history](docs/demo.md) |
