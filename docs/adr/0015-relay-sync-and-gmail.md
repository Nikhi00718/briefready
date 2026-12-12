# ADR-0015: Sealed answer relay and device sync; Gmail send with passkey approval and no stored tokens

- Status: accepted (2026-12-09); amended 2026-12-12 (Gmail not switched on, mail app added)

## Context

Round 3 improvement 1 (as submitted in Round 2): sending from Gmail with passkey approval, an encrypted
answer relay, and a waiting-on board shared across devices. BriefReady has no accounts and keeps work in
the browser (ADR-0001, ADR-0003). These parts need a server, and the decision is how little it can hold.

## Decision

1. **Relay = mailboxes of ciphertext.** Each link carries a per-brief mailbox id and AES-256-GCM key in
   the URL fragment. The client's page seals the same reply payload it would put in a reply link; the
   server stores it for 14 days. The freelancer's app opens it and sends it through the existing review
   page. Ids and keys are derived from one relay secret, so any of the freelancer's devices can collect.
2. **Sync = one sealed snapshot per freelancer.** A sync secret, shared by link or QR code, gives the
   vault id and key. Devices merge brief by brief (later `updatedAt` wins, deletions kept as records) and
   write with a version check (compare-and-set). Media, history, passkeys and Gmail tokens stay per device.
3. **Storage = Upstash Redis over REST**, through the Vercel Marketplace integration, with an in-memory
   store for development and tests. One small interface (`push`, `list`, `read`, `writeIf`).
4. **Gmail = code flow with PKCE, `gmail.send` only.** A function exchanges the code with the client
   secret and returns only the one-hour access token; no refresh token, nothing stored. The browser calls
   Gmail's send API directly (CSP `connect-src` allows only that address).
5. **Every email needs a passkey assertion over its exact text** (challenge = SHA-256 of recipient,
   subject, body), checked against the device's passkey public key, origin, relying party and the
   user-verified flag before the one send function will call Gmail.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Accounts with server-side storage of briefs and answers | Breaks the "nothing readable on a server" promise; needs auth, recovery, deletion requests |
| Gmail refresh tokens stored on the server, sending from a server job | A long-lived key to every user's mailbox on our server; sends could happen without the freelancer present |
| OAuth implicit flow (token in the URL fragment, no server) | Google documents it as insecure for single-page apps and recommends code flow with PKCE |
| Server-side passkey enforcement | Needs an account to bind the passkey to; without one it adds no protection over the in-browser check |
| Vercel Blob for storage | No compare-and-set or list append; Redis gives both with expiry |
| Auto-apply relayed answers | "People decide": the freelancer reviews every reply, as with links |

## Amendment (2026-12-12): mail app instead of Gmail for Round 3

The Google client is not set up for the Round 3 release, so Gmail sending stays off. `gmail.send` would show
every user an "unverified app" warning until Google verifies it. The passkey approval does not depend on
Gmail, so it stays: an approved email opens as a draft in the freelancer's mail app. `draftApproved` applies
the same check as `sendApproved`. What is lost: the last press of Send happens outside the app, which
cannot confirm it. The Gmail code stays behind its setting.

## Consequences

- **What it gives.** Answers and signatures arrive without the client sending anything back; the same
  briefs on phone and laptop; email from the freelancer's own address with a signed record of each send.
- **What the server sees.** Ids, sizes, times, IP addresses for rate limits; never content or keys.
- **Costs and setup.** An Upstash store and a Google Cloud OAuth client; `gmail.send` needs Google's
  verification before public use.
- **Limits.** The passkey check runs in the freelancer's browser; it makes sends deliberate and recorded,
  not impossible for code running in that page. Answer rate and time to answers are not measured yet.
