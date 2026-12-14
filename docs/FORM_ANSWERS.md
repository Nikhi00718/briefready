# Round 3 form answers, field by field

Copy each answer into the field with the same name. Plain text, no dashes, so it pastes cleanly.
Only the team leader (Nikhil) submits the form, once, for the whole team.

---

## The final working project link

https://briefready-bice.vercel.app

## The final source-code repository

https://github.com/Nikhi00718/briefready

## Google Drive link to your final product PDF

Upload `BriefReady_TeamPicka_Round3.pdf` to Google Drive, choose Share, set General access to "Anyone with the link" and the role to Viewer, copy the link and paste it here. Then open that link in a private window to make sure it opens.

---

## The complete list of features

Paste a message or a WhatsApp chat export and get a brief
Landing page with a reviewed example, then separate New brief and My briefs pages
Save to My briefs to finish a message later
Demo workspace with three sample jobs at different stages, no login
Record a voice note in the browser, or add one as a file
Every word of a voice note keeps its time; a requirement from it plays the second the client said it
Add a screenshot, or drop or paste one; it is read on the device in English and nine Indian languages
A requirement from a screenshot opens the image with the words outlined
Phone numbers, emails, UPI IDs and ID numbers are covered automatically
Cover tool to black out faces and names in a screenshot
Reads Hindi, Tamil, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati and Punjabi mixed with English
Detects the kind of project: website, app, design or custom
Confirmed requirements, each with the client's exact words as proof
Unclear wording, with what it could mean
Missing decisions, 12 to 15 for each kind of project
What the client does not want, kept out of the work and listed as not included
Warnings for risky phrases such as "unlimited revisions"
Deliverables checklist and readiness score
Edit anything; copy as Markdown, plain text or WhatsApp; download or print
At most five questions a round and three rounds, ranked by how much each answer is worth
One tap answer page for the client, no login
Understands "not sure", vague answers and answers that contradict the message
Client pages in Hindi, Tamil, Kannada, Telugu, Marathi and Bengali with the English next to it
Client answers, signatures and approvals come back by themselves, encrypted
Live price range from the freelancer's own rates, with a budget check
Client signs one exact agreement text, identified by its fingerprint
Change orders with price and extra working days
Version history compared with the signed text
Delivery acceptance, invoice, UPI pay link and QR code
Client can tap "I've paid" with the UPI reference; the freelancer confirms after checking
MSMED Act payment terms, late interest estimate and an evidence pack
Waiting board with one polite reminder for each item
Client memory: "Same as last time?"
Optional AI second read; every suggestion is checked against the client's exact words
Instructions hidden inside a client message are treated as text and never obeyed
Every email is approved with the freelancer's fingerprint, face or PIN, then opens in their own mail app
The same briefs on phone and laptop, encrypted before upload
Opens and reviews messages offline after the first visit
A broken page shows a calm message and the saved briefs stay safe

## Technical architecture and implementation summary

BriefReady is a website built with TypeScript and React 19, bundled with Vite and hosted on Vercel. At its centre is a plain TypeScript engine with no screen, storage or network code, so the same engine runs in the browser and in our tests.

Components and data flow. The freelancer pastes a message, records or adds a voice note, or adds a screenshot. Text is checked for personal details and for its language in the browser. Screenshots are read in the browser with Tesseract and personal details are covered before the image is kept. Voice notes go to our /api/transcribe function, which sends them to Whisper large v3 turbo on Groq and returns every word with its time. The engine then finds requirements with rules, and every requirement is created from an exact piece of the client's words. A checklist for each kind of project shows what is missing, and the question agent ranks questions by how much each answer would narrow the price. Briefs are stored in the browser.

Talking to the client. Question, agreement and invoice links carry their data after the # in the address, which browsers never send to a server. When the client answers, signs or says they paid, their page encrypts the reply with AES 256 GCM and posts it to /api/relay. The freelancer's app collects it and opens it with a key only their devices hold. Sync between phone and laptop works the same way through /api/sync. Upstash Redis stores only this encrypted data, for 14 days (replies) or 90 days (sync).

Models and APIs. Whisper large v3 turbo for speech and gpt oss 120b for the optional AI second read, both on Groq. The AI can only suggest: code checks that each suggestion quotes the client exactly, that its numbers match, that it is on the right topic and not something the client ruled out. WebAuthn passkeys approve every email. UPI deep links and QR codes for payment.

Infrastructure. Vercel static hosting plus five serverless functions, Upstash Redis, a service worker for offline use, GitHub Actions for type checks, tests, the build and a dependency audit. Strict browser security headers, requests from other websites refused, and usage limits shared across all servers with a daily cap so nobody can use up the free speech and AI quota.

Hardest problem we solved. Making sure the app never tells a freelancer the client asked for something the client did not say. It had to hold across typing, speech and screenshots and across Indian language mixes. "No blog please" and "blog vendam" were first read as a request for a blog. "Venam" means "want" in Tamil but "do not want" in Malayalam, so we detect the language before reading it. A hidden instruction in a message once made the AI add "Budget 5 lakh". We solved it with one rule for every input: every word keeps its exact position in the text, its time in the voice note or its place on the image, and nothing becomes a requirement unless its quote is an exact piece of what the client sent. Things the client ruled out, and text that gives orders, can never count as proof.

## Testing details

What we tested and how.

Unit and integration tests: 461 automated tests, all passing, run on every change in GitHub Actions. They cover the reading engine, the question agent, links, security, the nine languages, the encrypted relay and sync, passkeys, voice notes, screenshots, invoices and the demo.

Benchmarks that run with the tests. BriefBench, 30 labelled messages: quotes exact 100 percent, open decisions found 95.1 percent, false flags 1.6 percent. LangBench, 39 messages in nine Indian language mixes: 87.3 percent of the client's decisions understood on 18 new messages at the first try, 99.3 percent of all 39 after fixes. MediaBench, 12 voice and screenshot cases: every quote leads back to its exact time or place. AgentBench, 17 simulated clients: no wrong decisions recorded.

Manual tests on the live site with a test browser: questions sent, answered as the client and the reply arriving by itself; sync to a cleared browser; recording a voice note; a sample screenshot read and covered; the AI second read; passkey approval in Microsoft Edge with a virtual security device, dropped after a one word edit; signature, change order and delivery acceptance; "I've paid" arriving and the invoice marked paid; opening and reviewing a brief with the network off; requests from other websites refused; an accessibility check (WCAG 2 AA) of 30 screens on laptop and phone with no issues left.

What we found and fixed. "No blog please" was confirmed as a blog. "Budget 5000" without rupees or k was missed. "Venam" was read the wrong way in Malayalam. A hidden instruction got a false budget past the AI. "Unlimited revisions" showed as an agreed term. After signing, the estimate still showed instead of the agreed price. Faces in screenshots could not be covered in most browsers. Pop ups were trapped inside cards on phones. Low contrast text on some cards. On the last day, a brief opened offline from the new pages failed because part of the app had not been saved; the app now saves every file on the first visit.

Still known to be imperfect. We have not run user tests with freelancers yet. The benchmark messages were written by us, not collected from real clients. Voice was tested with a computer generated English voice, so accuracy on real Hinglish or Tanglish speech is not measured, and in one test it heard "30k" as "33k". Translations and the Indian language word lists have not been checked by native speakers. The passkey has not been tried with a real fingerprint reader. Sending straight from Gmail is written but switched off.

---

## Improvement 1: what you committed to, and what you delivered

Committed: hands free sending and an answer relay. Send only Gmail where every email needs the freelancer's passkey on that exact text, an end to end encrypted relay so answers, signatures and acceptances arrive automatically, and the waiting board and client memory synced across devices.

Delivered: the encrypted relay is live. Client answers, signatures, change order approvals, delivery acceptance and "I've paid" notes arrive by themselves, encrypted in the client's browser, and wait under Replies arrived until the freelancer reviews them. Sync is live: briefs, the waiting board and client memory appear on a second device after scanning a code, encrypted before upload. The passkey is live: the freelancer's fingerprint, face or PIN approves the exact recipient, subject and text of every email, and changing one word cancels the approval.

Not delivered as promised: sending straight from Gmail. The code is written but switched off, because Google must review apps that send mail, and until then every user sees an "unverified app" warning. The approved email opens in the freelancer's own mail app instead, ready to send.

## Improvement 2: what you committed to, and what you delivered

Committed: voice notes and chat screenshots as input, with Hinglish transcription and timestamped receipts, OCR with face and phone redaction, and the "no receipt, no fact" rule kept for audio and images.

Delivered: voice notes can be recorded in the browser or added as a file. Every word keeps its time, and each requirement from a voice note plays the second the client said it ("0:07 in voice note 1"). Screenshots are read on the device in English and nine Indian languages, and each requirement opens the image with the words outlined. Phone numbers, emails and UPI IDs are covered automatically before the image is kept. The "no receipt, no fact" rule applies to voice and images exactly as to text.

Changed from the plan: faces are covered with a cover tool the freelancer drags over the face, not automatically, because browsers do not offer face detection by default and a face missed silently would be worse than a manual step. We use a speech service (Whisper on Groq) instead of running our own server. Hinglish transcription works, but its accuracy on real Hinglish speech is not measured yet; we tested with a computer generated English voice.

## Improvement 3: what you committed to, and what you delivered

Committed: client pages in Indian languages. The client answers, signs, approves and pays in Hindi, Tamil, Kannada, Telugu, Marathi or Bengali, answers map back to the same decisions, and the agreement shows both languages so the client signs the version they read.

Delivered: all six languages are live for questions, agreements, change orders, delivery notes, invoices and the "I've paid" button. The client taps an option in their language and the English option comes back, so the brief and price are the same as in English. Every document shows the translation next to the English, and one fingerprint covers both, so the client signs exactly what they read. We went further: the app now also reads clients who mix English with nine Indian languages, in English letters or their own script, and offers client pages in that language.

Still to do: the translations are drafts that have not been checked by native speakers yet.

## Anything else you improved after Round 2

A landing page that shows a reviewed example first, with separate New brief and My briefs pages and Save to My briefs. Things the client rules out ("no blog please", "blog vendam") are kept out of the work and listed as not included. Plain amounts like "budget 5000", amounts in words and ranges are understood. Text in a message that gives orders can no longer be used as proof, even by the AI. Risky wording such as "unlimited revisions" is never shown as agreed. After signing, the agreed price replaces the estimate. The AI second read is live on the site. A demo workspace and a 3 minute tour. Recording voice notes in the browser, and dropping or pasting files. The client can say "I've paid". Requests from other websites are refused and usage limits are shared across servers with a daily cap. Offline use now covers every page. An accessibility pass with no issues left on 30 screens, and phone layouts reworked.

---

## Product roadmap and future development plan

Who it is for: freelancers and small studios in India who get work over WhatsApp, starting with web, app and design work.

Next 30 days, prove it with real people. Five freelancers use it on live jobs; the target is under 5 minutes from a client message to questions sent. Collect 40 real client messages with permission and label them separately by both of us, so our accuracy numbers come from real clients. Native speakers review all six translations and the word lists. Measure voice accuracy on real Hinglish and Tanglish voice notes. What it takes: our time, five freelancers from our network, one reviewer per language.

1 to 3 months, finish what changed. Pass Google's review so emails send straight from Gmail with the same passkey check. Client pages in Malayalam, Gujarati and Punjabi, which the app already reads. Automatic face covering on the device, with the manual tool kept as a check. Questions and reminders through WhatsApp Business after Meta approval. What it takes: Google and Meta approvals, a privacy policy and a verified domain.

3 to 6 months, from a tool to a business. Shared briefs for small teams with roles. Rate insights showing how similar jobs were priced, from freelancers who choose to share. UPI payment status matched to the invoice. Price books for photography, video, events and tuition. What it takes: a payment partner for UPI status, and a database for shared briefs.

How it earns: free for a few active briefs, and a low monthly plan for unlimited briefs, sync, voice notes and evidence packs. Most work happens in the browser, so running costs stay low. We will test the price with the first 20 freelancers.

---

## Before you press Submit

Tick a box only after you have done it yourself:

1. Open the project link, the repository link and the Drive PDF link in a private window, and check that all three open.
2. The repository is public and everything is pushed (checked: the final version is on GitHub and tagged `round3-submission`).
3. The Drive PDF is shared as "Anyone with the link", Viewer.
4. Every feature listed works on the live site (checked on 14 December).
5. The three improvement answers match the product, including what changed.
6. Only you, as team leader, submit the form, once.
