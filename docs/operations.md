# Development and hosting

## Local practice walkthrough

On a computer or in Termux, use Node.js 24. From the repository root, run `npm start` and open http://127.0.0.1:4173 on that device. Leave Telegram credentials empty for this walkthrough. The local server uses Node's built-in SQLite and the bundled Even Hub SDK.

1. Select **+ Add sample request**. Nadia's expired registration link appears as **Unassigned**.
2. Select **I’ll handle this**. The card becomes **In progress** and the activity log records the claim.
3. Select **Ask for confirmation**. The card stays at **Awaiting confirmation**.
4. Select **Confirm as requester** to play Nadia's role. The card becomes **Resolved**. Reload the page to see the recorded activity.

## Production hosting

The production build registers the webhook while retaining pending updates. Set `TELEGRAM_BOT_TOKEN` and connect a private Blob store with `BLOB_READ_WRITE_TOKEN` once for the service. Individual groups do not supply credentials. The original group's configured IDs support existing sessions and old confirmation buttons. The archive is a SQLite snapshot per group. Each mutation uses an ETag-conditional write. An outbox persists Telegram replies alongside ticket transitions and retries on incoming updates or an authenticated inbox refresh. Delivery is at least once. If delivery stops after first posting a status message and before saving its Telegram message ID, a retry can create a duplicate. Later updates edit the saved message.

The production archive starts independently of the Termux archive. Production confirmation buttons use a separate callback prefix so old local tickets cannot confirm new ones with the same number. Use a different bot token to test local polling while the production webhook is active.

## Reproduce the local Telegram integration

Use a test group with the admin's permission and two Telegram accounts, one requester and one moderator.

1. Create a test bot with @BotFather, keep privacy mode enabled and add it to the test group. Allow it to reply. Use one polling process per token and remove any active webhook before starting.
2. Copy `.env.example` to `.env`. Set `TELEGRAM_BOT_TOKEN`, the numeric `TELEGRAM_CHAT_ID`, and the moderator's numeric `MODERATOR_ID`. Set `MODERATOR_NAME` to the name the group should see. Keep the token on the moderator's device.
3. Restart `npm start`. Open the local dashboard on the moderator's device. Check the incoming-message and delivery indicators.
4. From the requester account, send `/req@YourBot The registration link has expired. Can you share a new one?` Replace `YourBot` with the bot username. Look for a numbered acknowledgement under the original message.
5. Claim the card on G2 or the dashboard. Supply the corrected link in the group yourself, then mark the card complete. The bot posts a **Yes, I got help** button. Try it from the moderator account first, then from the requester account. Only the original requester can close the card. Check that the dashboard shows **Resolved**.

Members can reply to their own text, or a moderator can reply to a member’s text, with `/tag@YourBot` to create a card. A member's direct reply to the bot ending in a question mark also creates one.

<details>
<summary>Find the group and sender IDs</summary>

With the server stopped, send a group command addressed to the bot. With the token set in the local `.env`, run:

```sh
node --env-file=.env --input-type=module <<'JS'
const url = 'https://api.telegram.org/bot' + process.env.TELEGRAM_BOT_TOKEN + '/getUpdates';
const data = await (await fetch(url)).json();
for (const {message} of data.result || []) {
  if (message) console.log({group: message.chat.id, sender: message.from?.id});
}
JS
```

</details>

## Data and verification

The server listens on loopback. Anyone using the moderator's local dashboard can act as that moderator. Practice mode and Telegram mode use separate SQLite files under `data/`. Each request stores up to 500 characters, its Telegram identifiers where available, and timestamps for each transition. State changes and outgoing replies are queued together. A retry after interrupted delivery can produce a duplicate Telegram reply.

To clear a group's local archive, stop the server and remove that group's database and its matching WAL and SHM files. Telegram messages are managed separately in the group.

Run `npm test` to check the state transitions and Telegram intake rules. GitHub Actions also builds the web assets and checks the sign-in screen, group settings, inbox and browser preview at widths of 390, 768 and 1440 pixels. The desktop test also clicks through claim and completion and observes the refresh after simulated requester confirmation. Those checks cover the local logic and browser UI. A recorded two-account Telegram run with the G2 simulator remains the next piece of demo evidence. [CI results](https://github.com/ntfound-dev/ClosedLoop/actions)

## Payment operations

Production processes Telegram Stars pre-checkout queries, payment receipts and refund updates through the authenticated webhook. Each group's archive stores Telegram charge IDs to deduplicate receipts. Refunds reverse the pack; any credits already spent are offset against future top-ups. Existing tickets from before metering are grandfathered. Local practice is unmetered.

The account configured in MODERATOR_ID handles /paysupport. Keep a private bot conversation open on that account. Reply privately through the bot with `/payreply USER_ID response`. For an approved refund, use `/payrefund GROUP_ID TELEGRAM_CHARGE_ID` in that private chat. Verify the receipt before authorizing a refund. Retain recoverable backups of the private group archives, including payment records.

## Voice transcription

Set `GROQ_API_KEY` in the ClosedLoop Vercel project's Production environment and redeploy. Both voice workflows send the selected audio clip to Groq through its official Node SDK using the English language setting and the full Whisper large-v3 model. Notify group members before tagging voice notes. ClosedLoop saves ticket text and the original Telegram message reference; audio is held in memory while processing. On a paired G2 with an authorized session, moderators can check status and browse any displayed ticket by voice, including resolved tickets. Taking a request requires an open ticket. Asking for confirmation requires an in-progress ticket. See the [English commands](g2.md#speak-a-moderator-action). Plain text and tap actions work without the key. See [Groq audio documentation](https://console.groq.com/docs/speech-to-text).

### Voice intent provider

Keep `GROQ_API_KEY` configured for transcription. After transcription, ClosedLoop checks explicit commands first. For other wording it sends the short command transcript to the selected provider to interpret **next**, **previous** or **status**. Claim and complete use explicit commands and the existing moderator authorization checks.

| `VOICE_INTENT_PROVIDER` | Server credential | Default intent model |
| --- | --- | --- |
| `groq` (default) | `GROQ_API_KEY` | `llama-3.1-8b-instant` |
| `openai` | `OPENAI_API_KEY` | `gpt-4.1-mini` |
| `anthropic` | `ANTHROPIC_API_KEY` | `claude-haiku-4-5` |

Set the provider and its key in Vercel Production, then redeploy. Optionally set `VOICE_INTENT_MODEL` to a compatible model available to your account. If the provider is unavailable, the user can retry with an explicit command.
