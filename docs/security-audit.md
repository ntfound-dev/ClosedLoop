# ClosedLoop security audit

**25 November 2026.** Defensive source and dependency review of baseline [d485e7c](https://github.com/ntfound-dev/ClosedLoop/commit/d485e7c1697ffbe70f9581ebc1a8191f7ad0e00a). The changes accompanying this report address two findings. Risk ratings below describe impact in this application. npm severity is reported separately.

## Findings and disposition

| Finding | Assessment | Disposition |
| --- | --- | --- |
| Web sign-in link could issue multiple sessions during its five-minute life | Medium. Possession of another admin’s still-valid private link could grant access to that group’s inbox and moderator actions. | Fixed. Web login and G2 pairing atomically record a keyed digest in the group archive before issuing a session. A spent link requires a fresh private link. The first person to redeem a disclosed link can still use it. |
| A production dependency included Zod 4.1.11 | npm reported four High entries from **one underlying advisory** in the Zod → Vercel CLI config → OIDC → Blob dependency chain. Reachability of the affected validation logic from a ClosedLoop input was not established. | Fixed in the lockfile. A scoped override selects Zod 4.6.6 for CLI config. A clean install and full `npm audit --json` returned zero known advisories for the revised lockfile on the review date. [Advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) |
| Voice provider usage has size limits but no application-level request budget | Medium, open. An authorized admin can incur repeated transcription or intent-classification costs. Request credits meter ticket creation, not spoken navigation. | Prioritize a durable per-admin and per-group usage limit before broad paid rollout. Verify actual provider spending controls separately. |
| Ticket archives and G2 sessions contain private data | Open operational risk. Ticket text, names, identifiers and timestamps persist per group. A paired client retains its bearer token in browser storage. | Define retention and deletion procedures, verify backup access and restoration, and disconnect shared G2 clients after use. Loss of admin membership blocks subsequent authorized requests. |

## Controls checked in source

- **Telegram intake.** Production registration sets the webhook secret. The handler compares the incoming secret before processing updates. The registration keeps pending updates. [Build registration](../hosting/register.mjs) · [API](../api/live.js)
- **Identity and isolation.** Signed grants bind purpose, expiry, user and group. Browser sessions use Secure, HttpOnly, SameSite=Strict cookies. Browser POSTs require the configured origin and application header. The G2 API authenticates a distinct bearer token. Reads, group switches and moderator actions check Telegram admin membership. The requester’s Telegram identity gates final confirmation. [Identity](../live/config.js) · [Group authorization](../live/groups.js)
- **Storage.** Private Blob objects hold per-group SQLite snapshots. Conditional writes retry on version conflicts. Ticket transitions and pending replies persist together. Delivery is at least once. [Archive](../live/archive.js) · [Store](../store.js)
- **Stars.** The invoice payload binds payer, group and price. Pre-checkout checks currency, amount and current group admin status. The receipt ledger deduplicates charge IDs. Refund commands require the configured operator in private chat. [Billing](../live/billing.js) · [Credit tests](../test/credits.test.js)
- **Voice and AI.** Browser audio and G2 PCM have size limits. As of 26 November 2026, a speaker can tag their own voice note. Tagging someone else’s note requires a current group admin. Groq receives selected audio. An optional intent provider receives a short transcript. Only navigation and status outputs are accepted from that classifier. Explicit ticket changes pass through the server's authorization and state checks. [Voice implementation](../live/voice.js) · [Configuration](operations.md#voice-intent-provider)

## Evidence and limits

Run `npm ci`, `npm audit` and `npm test` with Node 24. Login redemption coverage is in [web group tests](../test/web-groups.test.js). Separate suites exercise [G2 grants](../test/g2.test.js), [requester confirmation and group separation](../test/webhook.test.js), billing and voice. [CI history](https://github.com/ntfound-dev/ClosedLoop/actions)

This review covers repository code, the npm lockfile and automated tests. It does not attest to Vercel team permissions, secret rotation, provider account settings, retained logs, backup restoration, real-money reconciliation or physical G2 device security. No live payment, refund, tenant-data inspection or production attack simulation was part of this review.
