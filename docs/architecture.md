# How a request moves through ClosedLoop

1. Telegram sends a group update to the Vercel webhook. A member can send a request with `/minta`. An admin can also reply to an existing message with `/tandai`. The bot keeps the requester and source message together.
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
