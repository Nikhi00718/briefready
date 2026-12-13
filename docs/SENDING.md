# Hands-free sending: answer relay, sync and email

Round 3 improvement 1. Until now the freelancer sent every link by hand and the client had to send a
reply link back. Three optional parts remove those steps without giving up the rules BriefReady is built
on: nothing is applied without the freelancer, nothing is sent without the freelancer, and the server
cannot read the work.

## 1. Answer relay: replies come back by themselves

- Each question link and sign-off link also carries a private **mailbox id and key** for that brief, after
  the `#` (browsers never send that part to a server).
- When the client presses **Send my answers** (or signs, or taps **I've paid** on an invoice), their page seals the reply with that key
  (AES-256-GCM) and posts it to `/api/relay`. They see "Sent to {name}"; the WhatsApp message is still
  offered, but no longer needed.
- The freelancer's app checks the mailboxes of briefs that are waiting on the client, every minute while
  it is open. New replies appear under **Replies arrived**. **Review** opens the same page as a reply
  link, where the freelancer applies or records it. Replies already applied are not shown again.
- The server keeps sealed messages for **14 days**, at most 50 per mailbox. It cannot read them, and it
  cannot make one the app will accept: opening needs the key, and the reply then goes through the same
  checks as a reply link (brief, round, one-time code, expiry, fingerprint).

Mailbox ids and keys are derived from one secret kept by the freelancer's devices, so every linked device
can collect replies. If the relay is off, links work exactly as before.

## 2. Sync across devices

- **Your other devices → Turn on sync** on the start page. **Link another device** shows a link and a QR
  code; opening it on the phone or laptop joins that device.
- Each device seals its briefs and settings (name, rates, payee details) with a key derived from the sync
  secret and merges with the stored copy **brief by brief: the later edit wins**. A brief deleted on one
  device is deleted on the others unless it was edited later. The waiting board and client memory follow,
  because they are worked out from the briefs.
- Sync runs on start, a few seconds after a change, when the tab comes back, and every two minutes.
  Versions stop two devices overwriting each other; the loser merges and tries again.
- **Not synced:** voice notes and screenshots, version history, passkeys and the Gmail sign-in. They stay
  on each device.
- The stored copy expires **90 days** after the last sync. **Turn off here** stops syncing on that device.
  **Wipe all** clears the device and does not touch the stored copy.

Anyone with the sync link can read the briefs. The app says so where the link is shown.

## 3. Send by email, approved with a passkey

**What is live (12 Dec):** the passkey approval, with the approved email opening as a draft in your own mail
app, where you press Send. Sending straight from Gmail is built and covered by tests with a stand-in for
Google, but it is **not switched on** and has not been tried against Google: it needs a Google Cloud app, and
public use needs Google's verification. This is a change from the Round 2 plan.

- **Mail app.** After approval, *Open in your mail app* opens the exact text that was approved. Long client
  links do not fit in a draft link, so past 1,900 characters the message is copied and you paste it. The
  app cannot see whether you pressed Send, so the record says *approved and opened*, and a reminder is marked
  sent only when you press *I sent it*.

With Gmail switched on:


- **Send by email** appears next to WhatsApp when sending questions, agreements, change orders, delivery
  notes and reminders.
- **Connect Gmail** once an hour: Google's own page asks for one permission, *send email on your behalf*
  (`gmail.send`). BriefReady cannot read, search or delete mail. The sign-in uses the code flow with
  PKCE; `/api/gmail` swaps the one-time code for a one-hour token and stores nothing; no refresh token is
  kept. The token lives in this tab only.
- **Set up passkey** once per device (fingerprint, face or PIN). Every email is approved by the passkey
  over its **exact** recipient, subject and text: the passkey signs their SHA-256. The app checks the
  signature against the passkey's public key, this site, and that you were verified, and only then sends.
  Change a word and it asks again. The brief keeps a record of each email: when, to whom, the subject, what
  it was for, and the fingerprint that was signed.
- With Gmail, the email goes from the browser straight to Gmail's API (the only outside address the site may call).

## Switching it on (site owner)

| Part | What to set up | Variables |
| --- | --- | --- |
| Relay and sync | A Redis store from the Vercel Marketplace (Upstash for Redis), connected to the project | `KV_REST_API_URL`, `KV_REST_API_TOKEN` (set by the integration; `UPSTASH_REDIS_REST_URL` / `_TOKEN` also work) |
| Gmail | Google Cloud project → enable the Gmail API → OAuth consent screen (scope `gmail.send`; add test users while in testing) → OAuth client of type *Web application* with redirect URI `https://<your site>/` (and `http://localhost:5173/` for development) | `BRIEFREADY_GOOGLE_CLIENT_ID`, `BRIEFREADY_GOOGLE_CLIENT_SECRET` |

Without the store, the relay and sync stay hidden and links work as before. Without the Google client,
emails open in the mail app. In development the relay and sync use
memory storage automatically.

`gmail.send` is a sensitive scope: while the Google app is in testing, only the listed test users can
connect, and Google shows an "unverified app" notice. Public use needs Google's verification.

## Limits

- **The passkey check runs in the freelancer's own browser.** It makes every send a deliberate act with
  fingerprint, face or PIN on the exact text, and leaves a signed record. It is not a server-enforced
  control: no account system holds the passkey or the Gmail token, by design.
- **Anyone with a question link can also post to its mailbox**, just as they could make a reply link. The
  reply is checked like any reply before the freelancer can apply it.
- **The server sees** mailbox and vault ids, message sizes, times and IP addresses (for rate limits), not
  content.
- **Not measured yet:** answer rate and time to answers with the relay against reply links, which needs
  real use.

## Code map

| Part | File |
| --- | --- |
| Sealing, mailbox keys | `src/engine/relay.ts` |
| Sync snapshot, merge | `src/engine/sync.ts` |
| Email, passkey check, sending | `src/engine/mail.ts` |
| Relay and sync storage and endpoints | `server/relay.ts`, `api/relay.ts`, `api/sync.ts` |
| Gmail code exchange | `server/gmail.ts`, `api/gmail.ts` |
| Browser side | `src/ui/relay.ts`, `src/ui/sync.ts`, `src/ui/gmail.ts`, `src/ui/gmailConfig.ts` |
| UI | `src/ui/components/Arrived.tsx`, `SyncCard.tsx`, `EmailButton.tsx`, `SendEmail.tsx` |
| Tests | `tests/sending.test.ts`, `tests/security.test.ts` |
| Decision | [ADR-0015](adr/0015-relay-sync-and-gmail.md) |
