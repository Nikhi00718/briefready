# Round 3 form answers, ready to paste

Each answer is plain text with no dashes, so it pastes cleanly into any form. A short version is
given where forms usually limit length. The full detail is in [SUBMISSION.md](SUBMISSION.md) and the PDF.

## Final working project link

https://briefready-bice.vercel.app

## Final source code repository

https://github.com/Nikhi00718/briefready

## Final product PDF

Upload `BriefReady_TeamPicka_Round3.pdf` (12 pages). It is also in the repository at
https://github.com/Nikhi00718/briefready/blob/main/docs/BriefReady_TeamPicka_Round3.pdf

## Demo login or test account

There is no login and no account. Open the link and press Open the demo workspace to see three sample jobs at different stages, or press Start brief and follow the 3 minute tour there.

## Short description (one or two lines)

BriefReady turns a vague client message, voice note or screenshot into a brief where every requirement keeps the client's own words as proof, asks the client only what is missing in their own language, and carries the job through agreement, change orders, delivery and a UPI invoice.

## Complete list of features

Short version:

BriefReady reads a client's message, WhatsApp chat, voice note or screenshot, including Hinglish, Tanglish and seven more Indian language mixes. It shows what the client confirmed in their own words, what is unclear, what is missing and what they do not want. It asks at most five ranked questions a round through a one tap page in six Indian languages, and the answers come back by themselves, encrypted. It gives a live price range from the freelancer's own rates, gets the client's signature on the exact agreement, prices change orders, records delivery, and makes a UPI invoice the client can pay and mark as paid. It also has an optional AI second read where every suggestion is checked against the client's words, masking of personal details, a cover tool for faces, passkey approval for emails, sync between phone and laptop, offline use, a demo workspace, and a landing page with separate New brief and My briefs pages.

Full version: section 4 of SUBMISSION.md (33 features), or page 8 of the PDF.

## Technical architecture and implementation summary

Short version:

BriefReady is a pure TypeScript engine that runs in the browser and in our tests, with a React 19 interface built with Vite and hosted on Vercel. Rules read the message and every requirement is created from an exact piece of the client's words, so nothing can be invented. A checklist for each kind of project finds what is missing, and the question agent ranks questions by how much each answer is worth. Voice notes are transcribed by Whisper through Groq with a time for every word, and screenshots are read on the device with Tesseract. The optional AI read uses gpt oss 120b through Groq and can only suggest; code checks every suggestion. Replies and synced briefs are encrypted in the browser with AES 256 GCM before they reach Upstash Redis, so the server stores only data it cannot read. Security covers 28 written threats, strict browser headers, refusal of requests from other websites, shared usage limits with daily caps, and 461 automated tests in GitHub Actions.

## Improvements completed after Round 2

Short version:

We built all three improvements we promised. First, hands free sending: answers, signatures, change orders, delivery acceptance and payment notes now come back by themselves, encrypted, briefs sync between devices, and every email is approved with the freelancer's fingerprint, face or PIN. Second, voice notes and screenshots as input: a requirement from a voice note plays the second the client said it, one from a screenshot shows the words outlined, and voice notes can be recorded right in the browser. Third, client pages in Hindi, Tamil, Kannada, Telugu, Marathi and Bengali, with one signature over both languages, and the app now reads nine Indian languages mixed with English. We also fixed problems we found by testing our own product: "no blog please" was read as wanting a blog, plain budgets like "budget 5000" were missed, and a hidden instruction could push a false budget through the AI. Two things changed from the plan and are explained in the PDF: Gmail sending is written but switched off until Google's review, so emails open in the user's own mail app, and faces are covered with a cover tool instead of automatically.

## Testing details

Short version:

461 automated tests pass on every change in GitHub Actions. Four benchmarks run with them. BriefBench, 30 messages: quotes exact 100 percent, open decisions found 95.1 percent, false flags 1.6 percent. LangBench, 39 messages in nine language mixes: 87.3 percent understood on new messages at the first try, 99.3 percent after fixes. MediaBench, 12 voice and screenshot cases: every quote leads back to its time or place. AgentBench, 17 simulated clients: no wrong decisions. By hand on the live site we checked questions and replies arriving, sync, voice recording, screenshots, passkey approval, offline use, requests from other websites being refused, and an accessibility check of 30 screens on laptop and phone with no issues. Not yet tested: real client messages, real Hinglish or Tanglish voices, native speaker review of translations, and user tests with freelancers.

## Product roadmap and future development plan

Short version:

In the next 30 days we will test with five freelancers on real jobs, collect 40 real client messages with permission, have native speakers review every language and measure voice accuracy on real Hinglish and Tanglish notes. In one to three months we will finish Google's review to send from Gmail, add client pages in Malayalam, Gujarati and Punjabi, add automatic face covering and send questions through WhatsApp Business. In three to six months we will add shared briefs for small teams, UPI payment status matched to the invoice and price books for photography, video, events and tuition. It can earn through a free plan for a few active briefs and a low monthly plan for unlimited briefs, sync, voice notes and evidence packs.

## Your role and the part you built

Each member writes this in their own words. These are notes to start from.

**Nikhil V (team leader).** Change anything that does not sound like you.

I was the team leader. I built the engine that reads client messages and keeps every requirement tied to the client's exact words, the question agent, and the checks that stop the AI from adding anything the client did not say. In Round 3 I built the encrypted answer relay and sync, voice notes and screenshots as input, the reading of Indian language mixes, the "I've paid" flow, and the security work: the threat list, the browser headers and the usage limits. I also ran the benchmarks and wrote the tests.

**Vaishnavi D N S.** Write this yourself. Things to mention, if they are what you did: the landing page, the New brief and My briefs pages, Save to My briefs and the black theme you built on 14 December, the product and screen design, the client pages, the research into how freelancers and clients work, the papers you read, the client page translations, testing the app as a user, and the PDF.
