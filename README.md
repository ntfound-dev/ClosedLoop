# ClosedLoop

At an event, the check-in desk runs out of wristbands. A volunteer sends a request in Telegram. A floor coordinator sees it on Even G2 and taps to take the job. The desk can see who is coming. After the coordinator delivers the wristbands, the volunteer confirms receipt in Telegram.

Each Telegram group has its own inbox. Its current Telegram admins can handle requests. Track: **Messaging & News** at the [Heads Up hackathon](https://dorahacks.io/hackathon/even-realities/detail).

## Try it in your Telegram group

[Add ClosedLoop to Telegram](https://t.me/ClosedLoopDemo_bot?startgroup=setup) · [Open the admin inbox](https://closedloop-two.vercel.app)

Choose a group where you can add the bot. The hosted service runs on Vercel, so reviewers can use their own groups without setting environment variables or running Termux. For a walkthrough, use two Telegram accounts so the requester and the moderator can each try their part.

1. **Requester** — From a personal account, send the whole command and request as one message: `/minta@ClosedLoopDemo_bot Desk B is out of wristbands. Can someone bring a pack?` The bot replies to that request with a numbered status message. Anonymous admin messages carry the group's identity, so switch to your personal account before sending.
2. **Group admin** — Tap **I’ll handle this** in Telegram, the inbox or G2. The same Telegram status message now shows the claiming admin’s Telegram first name. Bring the wristbands to desk B, then tap **Ask for confirmation**. The ticket waits for the requester.
3. **Requester** — When the wristbands arrive, tap **Yes, I got help** on that message. Only the original requester's Telegram account can close the ticket. The inbox shows **Resolved**, with timestamps under **Ticket history**.

The bot edits its status message in place and removes all action buttons when the requester confirms. Ticket history stays available in the inbox. Messages sent before this change keep their original layout. Edits may require the requester to revisit the original thread to see the current action.

Each group has its own tickets. Multiple current admins can handle them. To open the web inbox, send `/inbox@ClosedLoopDemo_bot` in the group, tap **Open group inbox**, press **Start** in the private chat and follow the private inbox link. The link expires after five minutes. The session lasts up to eight hours and checks admin membership on each request. To switch groups, open the inbox from the other group's chat.

## See the G2 card from a browser

Open your authenticated inbox and select **Open G2 preview**, or use the [hosted browser preview](https://closedloop-two.vercel.app/?view=g2) in the same browser. The card uses the same ticket text and actions as the glasses. In production, **I’ll handle this** and **Ask for confirmation** update the real group ticket. The requester confirms in Telegram.

For local practice, run `npm start` with Telegram credentials unset, then open http://127.0.0.1:4173/?view=g2 and add a sample request. Both browser modes work without the desktop simulator. Use the official simulator below for SDK and touchpad testing.

## Verification status

| Surface | What has been checked |
| --- | --- |
| Production Telegram and web inbox | On 24 November 2026, a second group recorded a real request, claimed it, marked it complete and confirmed it through Telegram. The web inbox displayed **Resolved** and all four timestamps. One account exercised both roles in this manual run. |
| Even Hub simulator | Automated tests send two touchpad taps to claim and finish a practice ticket, then verify the resolved card after simulated requester confirmation. |
| G2 pairing and sessions | Automated tests cover single-use codes, group-scoped access, loss of admin rights and reopening the G2 client in the same browser profile. |
| Physical Even G2 | The installable package is available. An end-to-end run with a live Telegram ticket and taps on physical glasses is still pending. |

[Passing browser and simulator checks](https://github.com/ntfound-dev/ClosedLoop/actions/runs/45285879462)

## Connect the Even app to a live group

Pair your G2 with the Even Realities app. Open https://closedloop-two.vercel.app/g2-setup.html on another screen and scan the QR in the Even app's developer tools. For the simulator, launch it with https://closedloop-two.vercel.app/g2/index.html instead. In Telegram send `/inbox@ClosedLoopDemo_bot` in your group, open its inbox link and press Start. Copy the G2 code from the bot's private message into the pairing field inside ClosedLoop. Codes expire after five minutes and can be redeemed once. Reopening the same G2 client with its app data intact restores the paired session. To pair another group, open **Group settings & connection** and select **Disconnect G2 or switch group**. The device session lasts up to eight hours and rechecks group admin membership.

With the app open, have a member submit a request. Claim and finish the displayed ticket using the touchpad, then ask the member to confirm in Telegram. Check that the same ticket shows Resolved on the glasses. Physical device verification is pending.

Run `npm ci && node hosting/build.mjs` to produce `dist/ClosedLoop.ehpk` using the pinned Even Hub CLI. The package is also served at https://closedloop-two.vercel.app/ClosedLoop.ehpk for private-build testing.

## Hackathon scope and build history

The G2 interaction is designed for a moderator who is on their feet: read one member's request and tap to claim it. That tap updates the ticket’s status message in the same Telegram group so other moderators can see who is handling it. Keep ClosedLoop open on G2 during the demo. The bot reads updates directly from Telegram's Bot API. It does not read phone notifications or display alerts over another G2 app.

A ClosedLoop web UI and practice prototype already existed at the official kickoff (23 November 2026, 16:00 WITA). Vercel records a production deployment created that morning at 10:29 WITA. Later that day, the application source and GitHub Actions workflow were pushed to this repository, and the Playwright runner was fixed. The project uses the existing Even Hub SDK, Telegram Bot API, SQLite and sql.js.

## What to show in the submission video

Use the Even Hub simulator or a paired G2 and a consenting test group with fictional request text. Keep the G2 display and the original Telegram thread visible side by side.

| Time | Action and visible result |
| --- | --- |
| 0:00–0:30 | A volunteer asks for wristbands at desk B in Telegram. Show their request appearing as a single card on G2. |
| 0:30–1:00 | Tap to claim the card on G2. Show the claimant’s name on the original bot reply. |
| 1:00–1:45 | Deliver the wristbands to desk B and tap to mark the work complete on G2. Show the card waiting for the requester's confirmation. |
| 1:45–2:15 | The requester selects **Yes, I got help** in Telegram. Show the card changing to **Resolved** on G2. |

## Local practice walkthrough

On a computer or in Termux, use Node.js 24. From the repository root, run `npm start` and open http://127.0.0.1:4173 on that device. Leave Telegram credentials empty for this walkthrough. The local server uses Node's built-in SQLite and the bundled Even Hub SDK.

1. Select **+ Add sample request**. Nadia's expired registration link appears as **Unassigned**.
2. Select **I’ll handle this**. The card becomes **In progress** and the activity log records the claim.
3. Select **Ask for confirmation**. The card stays at **Awaiting confirmation**.
4. Select **Confirm as requester** to play Nadia's role. The card becomes **Resolved**. Reload the page to see the recorded activity.

## Production hosting

The production build registers the webhook while retaining pending updates. Set `TELEGRAM_BOT_TOKEN` and connect a private Blob store with `BLOB_READ_WRITE_TOKEN` once for the service. Individual groups do not supply credentials. The original group's configured IDs support existing sessions and old confirmation buttons. The archive is a SQLite snapshot per group. Each mutation uses an ETag-conditional write. An outbox persists Telegram replies alongside ticket transitions and retries on incoming updates or an authenticated inbox refresh. Delivery is at least once. If delivery stops after first posting a status message and before saving its Telegram message ID, a retry can create a duplicate. Later updates edit the saved message.

The production archive starts independently of the Termux archive. Production confirmation buttons use a separate callback prefix so old local tickets cannot confirm new ones with the same number. Use a different bot token to test local polling while the production webhook is active.

## Run the local practice flow in the simulator

With the local server running on a desktop, open a second terminal:

```sh
npx --yes @evenrealities/evenhub-simulator@0.9.5 http://127.0.0.1:4173
```

Look for **G2 connected**. The glasses show one card with the sender, up to 105 characters of the request, its status and the next action. Swipe between cards. Tap once to claim the displayed request. After doing the work, tap again to mark it complete. The ordinary browser shows a preview. Physical G2 hardware testing is still pending.

## Reproduce the local Telegram integration

Use a test group with the admin's permission and two Telegram accounts, one requester and one moderator.

1. Create a test bot with @BotFather, keep privacy mode enabled and add it to the test group. Allow it to reply. Use one polling process per token and remove any active webhook before starting.
2. Copy `.env.example` to `.env`. Set `TELEGRAM_BOT_TOKEN`, the numeric `TELEGRAM_CHAT_ID`, and the moderator's numeric `MODERATOR_ID`. Set `MODERATOR_NAME` to the name the group should see. Keep the token on the moderator's device.
3. Restart `npm start`. Open the local dashboard on the moderator's device. Check the incoming-message and delivery indicators.
4. From the requester account, send `/minta@YourBot The registration link has expired. Can you share a new one?` Replace `YourBot` with the bot username. Look for a numbered acknowledgement under the original message.
5. Claim the card on G2 or the dashboard. Supply the corrected link in the group yourself, then mark the card complete. The bot posts a **Yes, I got help** button. Try it from the moderator account first, then from the requester account. Only the original requester can close the card. Check that the dashboard shows **Resolved**.

A moderator can also reply to an existing member message with `/tandai@YourBot` to create a card. A member's direct reply to the bot ending in a question mark also creates one.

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

Run `npm test` to check the state transitions and Telegram intake rules. GitHub Actions also builds the web assets and checks the production sign-in screen at 390, 768 and 1440 pixels. Those checks cover the local logic and browser UI. A recorded two-account Telegram run with the G2 simulator remains the next piece of demo evidence. [CI results](https://github.com/ntfound-dev/ClosedLoop/actions)
