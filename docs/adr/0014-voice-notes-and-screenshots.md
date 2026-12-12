# ADR-0014: Voice notes through a speech API, screenshots read in the browser; receipts typed by source

- Status: accepted (2026-12-09)

## Context

Round 3 improvement 2 (as submitted in Round 2): take WhatsApp voice notes and screenshots as input,
with receipts that lead back to a time in the recording or a place on the image. BriefReady's rules run
on text and its guarantee is Quote Lock: a fact is shown only if its quote is an exact span of the
message. The Round 2 plan named faster-whisper and server-side OCR.

## Decision

1. **Sources become text with a map.** Each voice note or screenshot is turned into text plus, per word,
   its character span and either its time (`t0`, `t1`) or its box. The text is placed in the message
   under a header (`[Voice note 1]`). The engine and Quote Lock run unchanged; `receiptOf(brief, span)`
   maps any quote back to times or boxes.
2. **Voice notes: an OpenAI-compatible speech API** (Groq's free `whisper-large-v3-turbo` or OpenAI's `whisper-1`, chosen from the key) through
   one Vercel function, called only when the freelancer adds a voice note.
3. **Screenshots: OCR in the browser** with tesseract.js (Apache-2.0) and English + Hindi data, all
   served from this site. Personal details found in the read text, and faces where the browser can
   detect them, are blacked out before the image is stored.
4. **Media stays on the device** in IndexedDB, keyed by brief, and is deleted with the brief.
5. **The OCR worker gets its own CSP** (`/ocr/` only): `'wasm-unsafe-eval'` for WebAssembly, nothing
   else relaxed. The app's pages keep `script-src 'self'`.

## Alternatives considered

| Option | Why not |
| --- | --- |
| Self-hosted faster-whisper server (the Round 2 plan) | Needs a GPU or a slow CPU server running all the time; Vercel functions cannot host it |
| Whisper in the browser (transformers.js) | 40–150 MB model download per device, slow on the phones freelancers use, weaker on Hinglish |
| Server-side OCR | Would send client screenshots, often full of phone numbers and other chats, to a server for no gain |
| Cloud OCR (Google Vision and similar) | Same privacy problem, plus a key and a bill |
| Store receipts as text only | The point is that the freelancer can hear or see the client say it |

## Consequences

- **What it gives.** A requirement from a voice note plays the client saying it; one from a screenshot
  shows where it is. Quote precision stays 100% on audio and image receipts (MediaBench, synthetic).
- **Costs.** Voice notes need a provider key and send audio to that provider. The first screenshot
  downloads about 8 MB of OCR data.
- **Before relying on it.** Speech accuracy on Hinglish needs real consented recordings; the bench is
  synthetic.
