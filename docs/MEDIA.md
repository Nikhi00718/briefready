# Voice notes and screenshots

Round 3 improvement 2. Clients in India often send requirements as WhatsApp voice notes and
screenshots of other chats. BriefReady now takes both as input and keeps the receipt rule: every
requirement still points to the client's own words, and those words now lead back to **the moment in
the recording** or **the place on the image**.

## How it works

1. On the New brief page, press **Record** to record a voice note in the browser (up to 3 minutes; the
   browser asks for the microphone first), press **Add voice note or screenshot**, or drop or paste the
   files on the message box. One or more of each, with or without typed text. The screenshot language is
   under **Options**.
2. A voice note is sent to the speech service once, when you add it, and comes back as words with
   start and end times. A screenshot is read **in your browser** (OCR, English and Hindi); nothing
   about it leaves the device.
3. The words are added to the message under a header such as `[Voice note 1]`, and the review runs as
   usual. Quote Lock is unchanged: a requirement is shown only if its quote is an exact span of the
   message.
4. A receipt from a voice note shows **▶ 0:34 in voice note 1** and plays from just before the words to
   just after. A receipt from a screenshot shows **See it on screenshot 1**, which opens the image with
   the words outlined.

## Privacy

| What | Where it goes | Kept |
| --- | --- | --- |
| Voice note audio | To the speech provider set on the server (Groq or OpenAI, chosen by the key), only when you add it | In this browser (IndexedDB) for playback; not on our server |
| Screenshot | Nowhere: OCR runs in the browser with files served by this site (`/ocr/`), no CDN | In this browser, **after** phone numbers, emails, UPI IDs, links and ID numbers found in its text are blacked out. Faces and names: you cover them with **Cover a face or name** (drag over them, or one button for the chat's top bar); the words underneath leave the brief too |
| Words from either | Into the brief, like typed text; Privacy Shield masks personal details in exports and before AI | With the brief |

Deleting a brief, or **Wipe all**, deletes its recordings and screenshots too. The speech provider's own
data policy applies to the audio it receives; read it before switching voice notes on.

## Switching voice notes on (site owner)

Set these in the hosting environment (never in the code):

| Variable | Value |
| --- | --- |
| `BRIEFREADY_STT_KEY` | the provider's API key (required; without it the button says voice notes are off). A Groq key (`gsk_…`, free tier, no card) goes to Groq; any other key to OpenAI |
| `BRIEFREADY_STT_BASE_URL` | optional; default from the key: `https://api.groq.com/openai/v1` or `https://api.openai.com/v1` |
| `BRIEFREADY_STT_MODEL` | optional; default from the key: `whisper-large-v3-turbo` (Groq) or `whisper-1` (OpenAI). Word timings need a Whisper model; `gpt-4o-transcribe` does not return them |

The endpoint (`/api/transcribe`) takes audio only, up to 4 MB (a few minutes of WhatsApp audio), six
requests a minute per address, and asks for Hinglish in Latin letters so receipts match chat spelling.

## Measured

MediaBench ([bench/MEDIA_RESULTS.md](../bench/MEDIA_RESULTS.md)): 12 **synthetic** cases (6 voice-note
transcripts, 6 chat screenshots). Quote precision, number fidelity and receipt trace are 100%; gap recall
95.9%; false flags 3.7%. The misses are listed per case; for example a spoken "Budget is 25000 fixed" is
still treated as open. Synthetic means the text was written to look like Whisper and OCR output, so this
checks the receipt pipeline and the rules on spoken wording, not speech or OCR accuracy.

## Limits

- **Speech accuracy is not measured yet.** Word error rate on Hinglish needs real recordings from
  clients who agree to share them.
- **OCR reads printed chat text well and handwriting poorly.** Hindi in Devanagari is read; Tamil,
  Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati and Punjabi too, one at a time next to English. A bad read can only lose requirements, never invent them: anything shown is
  still an exact span of what was read, and you can see the image.
- **Covering is best effort.** It covers what the text patterns find. Faces are found automatically only in browsers with the experimental `FaceDetector` (behind a flag in Chrome), so in practice you cover them by hand. Check the
  image before sharing an export.
- **The first screenshot downloads about 8 MB** of OCR engine and language data (cached afterwards).

## Code map

| Part | File |
| --- | --- |
| Sources, composing, receipts (engine, pure) | `src/engine/sources.ts` |
| Transcription endpoint | `server/transcribe.ts`, `api/transcribe.ts` |
| OCR, covering personal details, upload (browser) | `src/ui/media.ts` |
| Self-hosted OCR files | `server/ocrAssets.ts` (copied to `dist/ocr/` at build) |
| Media storage | `src/storage/media.ts` |
| UI | `src/ui/components/MediaInputs.tsx`, `MediaReceipt.tsx` |
| Tests | `tests/media.test.ts`, `tests/mediabench.test.ts` |
| Decision | [ADR-0014](adr/0014-voice-notes-and-screenshots.md) |
