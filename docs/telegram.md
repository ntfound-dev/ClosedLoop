# Telegram group guide

## Try it in your Telegram group

[Add ClosedLoop to Telegram](https://t.me/ClosedLoopDemo_bot?startgroup=setup) · [Open the admin inbox](https://closedloop-two.vercel.app)

Choose a group where you can add the bot. The hosted service runs on Vercel, so reviewers can use their own groups without setting environment variables or running Termux. For a walkthrough, use two Telegram accounts so the requester and the moderator can each try their part.

1. **Requester** — From a personal account, send the whole command and request as one message: `/req@ClosedLoopDemo_bot Desk B is out of wristbands. Can someone bring a pack?` The bot replies to that request with a numbered status message. Anonymous admin messages carry the group's identity, so switch to your personal account before sending.
2. **Group admin** — Tap **I’ll handle this** on the Telegram reply, click it in the inbox, or hold the G2 touchpad and say **“Saya tangani”**. The same Telegram status message now shows the claiming admin’s Telegram first name. Bring the wristbands to desk B, then tap **Ask for confirmation**. The ticket waits for the requester.
3. **Requester** — When the wristbands arrive, tap **Yes, I got help** on that message. Only the original requester's Telegram account can close the ticket. The inbox shows **Resolved**, with timestamps under **Ticket history**.

`/req` is short for request. Existing groups can also use the `/minta` alias.

The bot edits its status message in place and removes all action buttons when the requester confirms. Ticket history stays available in the inbox. Messages sent before this change keep their original layout. Edits may require the requester to revisit the original thread to see the current action.

Each group has its own tickets. Multiple current admins can handle them. To open the web inbox, send `/inbox@ClosedLoopDemo_bot` in the group, tap **Open group inbox**, press **Start** in the private chat and follow the private inbox link. The private web link can be redeemed once and expires after five minutes. Request a fresh link to sign in on another device. The session lasts up to eight hours and checks admin membership on each request. To switch groups, open the inbox from the other group's chat.

## Shared group credits

Send `/credits@ClosedLoopDemo_bot` in the group to view its balance. Each group starts with 50 credits. Only a newly saved request consumes one credit. Replies, retries, G2 actions and confirmations are included. Existing tickets can be completed even when the balance is zero.

A current group admin can open the private invoice from the balance message and purchase 1,000 non-expiring credits for **50 Telegram Stars**. Check the group ID and price in the invoice. Telegram confirms payment before the bot adds credits. Check /credits again for the updated balance. For purchase help or a refund, privately send the bot `/paysupport` followed by the group ID, Telegram receipt reference and a description. Use `/terms` to read the package terms.

Members can save their own text request by replying to it with `/tag@ClosedLoopDemo_bot`. Admins can also tag another member’s message. The original sender remains the requester. The earlier `/tandai` alias also works.

## Turn a voice note into a request

Ask a member to send a short Telegram voice note (up to 60 seconds and 2 MB). The speaker or a current group admin replies directly to that note with `/tag@ClosedLoopDemo_bot`. For a short Indonesian or English recording, reply with `/tag@ClosedLoopDemo_bot id` or `/tag@ClosedLoopDemo_bot en` to specify its spoken language. A plain `/tag` uses automatic language detection. The bot transcribes the tagged audio and saves the text as a ticket. The original speaker remains the requester and confirms the outcome. One successful new ticket consumes one credit. If transcription fails, retry the tag or submit text. Ordinary voice notes are ignored.

## Speak a command on an existing ticket

In the web inbox, select a ticket and tap **Use microphone**. Wait for **Listening**, speak, then tap **Stop and send**. On a paired G2, hold the touchpad while speaking and release to send.

| Ticket | English | Indonesian | Result |
| --- | --- | --- | --- |
| Any | Ticket status | Status tiket | Show the current status |
| Any | Next ticket / Previous ticket | Berikutnya / Sebelumnya | Move toward a newer / older ticket |
| Open | I’ll handle this | Saya tangani | Take responsibility for the request |
| In progress | Mark complete | Minta konfirmasi | Ask the requester to confirm in Telegram |

The requester closes the ticket with **Yes, I got help**. Groq Whisper transcribes audio. The hosting operator can select Groq, OpenAI GPT or Anthropic Claude to interpret unfamiliar navigation and status wording. [Voice configuration](operations.md#voice-intent-provider) · [Pair a G2](g2.md#connect-the-even-app-to-a-live-group)

## Switch between groups on the web

Open `/inbox@ClosedLoopDemo_bot` in each group you administer and follow the private inbox link in the same browser. Under **Telegram group**, use **Group inbox** to revisit a group. The server rechecks your admin rights. Each group keeps its tickets and credits separate.

The group picker uses Telegram group titles. **People on tickets** lists names recorded on requests and claims in the active group. Members appear when they participate in a ticket. Existing tickets keep the names recorded at the time.

**Display** identifies the browser preview or G2 connection. **Telegram requests** shows how updates arrive. **Bot replies** shows whether outgoing updates are pending. **No pending replies** means the delivery queue is empty.

## Help and personal requests

Send `/help` in the group or private bot chat. The Telegram command menu shows group commands to members and adds `/inbox` for admins. Send `/mine` in a group and open **My active requests** in the private chat. Press Start if prompted. Each page shows up to five of your open, in-progress or waiting requests for that group, with the handler and original message link when available.

When asked whether help arrived, the original requester can choose **Still need help**. The ticket returns to the same handler, updates on the next inbox or G2 refresh, and uses no extra credit. After delivering help, the admin can ask again.
