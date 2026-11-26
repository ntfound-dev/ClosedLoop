# How a request moves through ClosedLoop

## Production architecture

```mermaid
flowchart TD
    TG["Telegram Bot API"] -->|Webhook updates| API["Vercel API"]
    UI["Web inbox or paired G2"] -->|Fetch tickets or submit action| API
    API -->|Ticket state or command result| UI
    API -->|Check group admin role| TG
    API <-->|Conditional snapshot writes and reads| DB["Private Blob storage: SQLite per group"]
    API -->|Send pending replies| OUT["Telegram delivery worker"]
    OUT <-->|Claim pending updates and record delivery| DB
    OUT -->|Send or edit ticket reply| TG
    API -->|Voice clip| ASR["Groq Whisper"]
    ASR -->|Transcript| API
    API -->|Unmatched command text| AI["Configured intent provider"]
    AI -->|Navigation or status intent| API
```

For a spoken moderator command, the API matches the transcript to a supported action. For unfamiliar wording, the server can ask Groq, OpenAI GPT or Anthropic Claude for a navigation or status intent. Tagged Telegram voice notes use the transcript as request text. The client can show status or move between cards locally. To claim or finish work, it submits a separate ticket action for the server to authorize.

## Ticket lifecycle

```mermaid
sequenceDiagram
    participant R as Requester in Telegram
    participant S as ClosedLoop
    participant A as Admin on G2 or web
    R->>S: Desk B needs wristbands
    S-->>R: Numbered ticket reply
    A->>S: Fetch group tickets
    S-->>A: Show Desk B request
    A->>S: I will handle this
    S-->>R: Help is on the way
    Note over A: Deliver wristbands to Desk B
    A->>S: Ask for confirmation
    S-->>R: Did you get help?
    R->>S: Yes, I got help
    S-->>R: Resolved
    A->>S: Refresh tickets
    S-->>A: Show resolved card
```

1. Telegram sends a group update to the Vercel webhook. A member can send a request with `/req`. A member can reply to their own message, or an admin can reply to another member’s message, with `/tag`. The bot keeps the requester and source message together.
2. The service persists the ticket and its pending Telegram update in the same group archive. The bot posts a numbered reply and saves its message ID so later transitions can edit it.
3. The inbox and paired G2 client fetch the group's tickets. A tap on G2 sends an action to the Vercel API. The server checks the user's current group admin role and the ticket's current state before saving the change.
4. When an admin asks for confirmation, the bot updates the reply with a confirmation button. Only the original requester can close a waiting ticket. The inbox and glasses pick up that change on refresh.

| Component | Implementation |
| --- | --- |
| Webhook and admin actions | [API routes](../api/live.js) and [group handling](../live/groups.js) |
| Ticket transitions and delivery | [SQLite store](../store.js) and [outbox worker](../live/delivery.js) |
| Per-group persistent storage | [Vercel Blob archive](../live/archive.js) |
| Browser and G2 interaction | [Client](../public/ui.js) |

Production uses one SQLite snapshot per group and conditional writes to handle concurrent changes. Read the [hosting guide](operations.md#production-hosting) for retry behavior and configuration.
