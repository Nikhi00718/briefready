# CodeAstra India 2026, Round 3 submission (Team Picka)

Team leader: Nikhil V. Member: Vaishnavi D N S. Product: **BriefReady**.

This page has one section for each item on the Round 3 list. The Round 2 version is in
[SUBMISSION_ROUND2.md](SUBMISSION_ROUND2.md).

## 1. Final working project link

https://briefready-bice.vercel.app

No account and no sign in. Press **Open the demo workspace** to start with three sample jobs, or press
**Start brief** and follow the 3 minute tour there. Samples are included for text, a Tanglish message and a screenshot.

## 2. Final source code repository

https://github.com/Nikhi00718/briefready

The Round 2 version is kept under the tag `round2-submission`.

## 3. Final product PDF

`docs/BriefReady_TeamPicka_Round3.pdf`, 12 pages.

## 4. Complete list of features

**Reading the client**
1. Paste a message or a WhatsApp chat export.
2. Add a voice note, or record one in the browser. Every word keeps its time. Files can be dropped or pasted. (Round 3)
3. Add a screenshot, or drop or paste one. It is read on the device, in English and nine Indian languages. (Round 3)
4. Understand clients who mix English with Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati or Punjabi. (Round 3)
5. Detect the kind of project: website, app, design or custom.

**The brief**

6. Confirmed requirements, each with the client's exact words (Quote Lock).
7. Unclear wording, with what it could mean (Vagueness Lens).
8. Missing decisions, 12 to 15 for each kind of project (Gap Map).
9. What the client does not want, listed as not included in the agreement. (Round 3)
10. Warnings for risky phrases such as "unlimited revisions" (Risk Radar).
11. Deliverables checklist, readiness score and a record of how everything was worked out.
12. Edit anything. Copy as Markdown, plain text or WhatsApp. Download or print.

**Asking the client**

13. At most five questions in a round and three rounds, ranked by how much each answer is worth.
14. One tap answer page with no login.
15. Understands "not sure", vague answers and answers that contradict the message.
16. Client pages in Hindi, Tamil, Kannada, Telugu, Marathi and Bengali. (Round 3)
17. Answers, signatures, approvals and "I've paid" notes come back by themselves, encrypted. (Round 3)

**Price, agreement and payment**

18. Live Rupee Quote from the freelancer's own rates, with a budget check.
19. Client signature on one exact text, identified by its fingerprint.
20. Change orders with price and extra working days for "small changes".
21. Version history, compared with the signed text.
22. Delivery acceptance, invoice, UPI pay link and QR code. The client can tap "I've paid" with the UPI reference; the freelancer marks it paid after checking. (I've paid: Round 3)
23. MSMED Act terms, interest estimate and an evidence pack.
24. Waiting board with one polite reminder for each item.
25. Client memory, with "Same as last time?" questions.

**Trust and everyday use**

26. Optional AI second read. Every suggestion is checked against the client's words. (Live since Round 3)
27. Instructions hidden in a message are treated as text and never obeyed.
28. Phone numbers, emails, UPI IDs and ID numbers are masked. A cover tool hides faces and names in screenshots. (Cover tool: Round 3)
29. A passkey (fingerprint, face or PIN) approves the exact text of every email. (Round 3)
30. The same briefs on phone and laptop, encrypted before upload. (Round 3)
31. Opens and reviews text offline after the first visit. If a page breaks, it shows a calm message and the briefs stay safe. (Round 3)
32. Demo workspace, sample screenshot and a guided tour. (Round 3)
33. A landing page with a reviewed example, separate New brief and My briefs pages, and Save to My briefs. (Round 3)

## 5. Technical architecture and implementation summary

BriefReady is one engine with everything else around it. The engine is plain TypeScript with no screen, storage or
server code, so the same engine runs in the browser and in the tests.

**How a message becomes a brief.** The text is checked for personal details and for its language. Rules then
find requirements, and every requirement is created from an exact piece of the client's message. A checklist for that
kind of project shows what is missing. The agent drafts one plain question for each open decision and ranks them.
Answers are understood before they are applied.

**Voice and images.** Each word of a voice note or screenshot keeps its position in the text, and its time or its
place on the image. One rule then covers typing, speech and images: no exact quote, no requirement.

**The AI's role.** The rules produce the whole brief without AI. The AI second read can only suggest. Each suggestion
must quote the client exactly, its numbers must match, it must be about the right topic, it must not be something the
client ruled out, and it must not come from a hidden instruction. Anything else is shown as blocked.

**Encryption.** Client replies and synced briefs are encrypted in the browser with AES 256 GCM. The keys travel in the
part of the link that browsers never send to a server. The server stores only encrypted data, for 14 days (replies)
or 90 days (sync).

**Stack.** TypeScript, React 19, Vite 8, Vitest, Vercel hosting and functions, Upstash Redis, Groq (Whisper large v3
turbo for speech, gpt oss 120b for the optional AI read) and Tesseract.js in the browser. GitHub Actions runs type
checks, tests, the build and a dependency audit.

**Security.** 28 threats are written down with their controls. Requests from other websites are refused, and usage limits
are shared across all server copies, with a daily cap so nobody can use up the speech and AI quota. Strict content security policy, size limits,
one time codes, expiry on links, and keys kept on the server.

More detail: [ARCHITECTURE.md](ARCHITECTURE.md), [SECURITY.md](SECURITY.md) and 15 decision records in [adr](adr).

## 6. Improvements completed after Round 2

These were built after the Round 2 submission, between 9 and 14 December.

**The three we named**

1. **Hands free sending.**
   Answers, signatures, change orders and delivery acceptance now arrive by themselves, encrypted. Briefs, the waiting
   board and client memory sync across devices. Every email needs a passkey on its exact text.
   *Changed:* we planned to send straight from Gmail. That code is written but switched off, because Google reviews
   apps that send mail and until then every user sees a warning. The approved email opens in the user's own mail app.
2. **Voice notes and screenshots as input.**
   A requirement from a voice note plays the second the client said it. One from a screenshot shows the words outlined.
   Phone numbers and emails are covered automatically.
   *Changed:* we use a speech service instead of our own server, we read screenshots on the device instead of on a
   server, and faces are covered by hand with a cover tool.
3. **Client pages in Indian languages.**
   Questions, agreements, change orders, delivery notes and invoices in six languages, with the English next to it and
   one signature over both. We also taught the app to read nine Indian languages mixed with English.

**Other improvements**

* "No blog please" is no longer read as a request for a blog.
* Plain amounts such as "budget 5000", amounts in words, and ranges are understood.
* A hidden instruction can no longer get a false budget into the brief through the AI.
* Agreements read better, and risky wording is never shown as agreed.
* After signing, the agreed price replaces the estimate.
* Demo workspace, sample screenshot, guided tour and a cleaner phone layout.
* Record a voice note in the browser, or drop and paste a voice note or screenshot.
* The client can say "I've paid" from the invoice page.
* A calmer start page: options folded away and a shorter tour.
* A landing page that shows a reviewed example first, then separate New brief and My briefs pages, and Save to
  My briefs for a message you want to finish later.

Every change from the original plan, with the reason, is in [CHANGES.md](CHANGES.md).

## 7. Testing details

**Automated:** 461 tests, all passing. They cover the engine, the agent, links, security, languages, the encrypted
relay, sync, passkeys, voice notes, screenshots and the demo.

**Benchmarks**

| Benchmark | Size | Result |
| --- | --- | --- |
| BriefBench | 30 messages | Quotes exact 100%. Open decisions found 95.1%. False flags 1.6%. On 14 new messages, first try: 97.0% and 1.7%, with 1 of 8 ruled out features wrongly confirmed, since fixed |
| LangBench | 39 messages in 9 language mixes | 18 new messages, first try: 87.3% understood. After fixes: 99.3% of all 39 |
| MediaBench | 12 voice and screenshot cases | Every quote leads back to its time or place. Open decisions found 95.9%. False flags 3.7% |
| AgentBench | 17 simulated clients | 0 wrong decisions. 95.2% correct. 82.4% ready to quote |

**By hand on the live site:** questions, reply, review and apply; sync to a cleared browser; a voice note; a
screenshot; recording with the Record button (a test microphone playing a computer voice); passkey approval in Microsoft Edge
with a virtual security device; opening the app with the network off; and an accessibility check (axe, WCAG 2 AA) of
30 screens at laptop and phone width, with no issues left (`scripts/audit.py`).
Signature, change order, delivery acceptance and "I've paid" through the relay were checked on a local copy.

**What is not tested yet**

* The benchmark messages were written by us, not collected from clients.
* Voice was tested with a computer generated English voice. Accuracy on real Hinglish or Tanglish speech is not measured.
* Translations and language word lists have not been checked by native speakers.
* We have not run user tests with freelancers yet.

More detail: [TESTING.md](TESTING.md) and the result files in [bench](../bench).

## 8. Product roadmap and future development plan

**Next 30 days: prove it with real people.** Five freelancers on live jobs, with a target of under 5 minutes from
message to questions sent. 40 real client messages shared with permission. Native speakers review every language.
Voice accuracy measured on real Hinglish and Tanglish notes.

**1 to 3 months: finish what changed.** Google's review, then sending from Gmail. Client pages in Malayalam, Gujarati
and Punjabi. Automatic face covering on the device. Questions and reminders through WhatsApp Business after approval.

**3 to 6 months: from a tool to a business.** Shared briefs for small teams. Rate insights from people who choose to
share. UPI payment status matched to the invoice. Price books for photography, video, events and tuition.

**How it can earn.** Free for a few active briefs, and a low monthly plan for unlimited briefs, sync, voice notes and
evidence packs. We will test the price with the first 20 freelancers.
