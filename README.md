# VoiceDesk BD · Bengali complaint analysis

This branch contains the React citizen form and the Express API for Phase 2. A citizen can speak, upload audio or type, correct a transcript, inspect a department recommendation and save the complaint.

[Sample recording](backend/tests/fixtures/mirpur-water.wav) · [Saved complaint](docs/saved.jpg)

## Run the citizen demo

Use Node.js 24 or newer with npm. Tested with Node.js 26 on Windows.

- On Windows, double-click [Start Demo.cmd](Start%20Demo.cmd). The first run installs dependencies and downloads about 290 MB of model files. Keep the terminal open.
- Alternatively, run these commands at the repository root.

```sh
npm ci
npm --prefix backend ci
npm run demo
```

Open the login URL printed in the terminal, normally [127.0.0.1:5174/login](http://127.0.0.1:5174/login). Use the local demo account `01000000000` / `BanglaDemo01`.

1. Select **অডিও ফাইল বেছে নিন** and choose `backend/tests/fixtures/mirpur-water.wav`. You can also type **মিরপুরে তিন দিন ধরে পানি আসছে না।**
2. Select **Analyze complaint**. Inspect the category, urgency, location and confidence. Expand **Department sources** for the retrieved evidence.
3. Edit the description and choose **Analyze again**. Check the area and category, then select **Submit complaint**.
4. Open **My complaints → View details**. Try **পানি নাই কারেন্টও নাই** in a second report to see human review.

![Example of the original transcript and analysis after editing](docs/edited.jpg)

The demo uses an isolated in-memory PostgreSQL database (PGlite) and a loopback API. Restarting clears reports and demo sessions. The models stay in `backend/.cache` and are excluded from Git. No API keys are required. The sample is synthetic Bangla speech. Browser speech recognition may use the browser provider's online service. File uploads and the recording fallback use the local speech model. The application stores the transcript and submitted text, without retaining the recording.

## Verify

```sh
npm test
npm run lint
npm run build
```

The [backend suite](backend/tests/phase2.test.js) runs the models, authenticated API and temporary database. [Voice control tests](src/components/BanglaVoiceInput.test.jsx) simulate browser speech and recording events in jsdom. A physical microphone needs browser permission and a separate manual check.

## Layout

| Area | Entry points |
| --- | --- |
| Voice capture, audio conversion | [BanglaVoiceInput](src/components/BanglaVoiceInput.jsx), [speech](src/services/speech.js), [Bangla CTC](backend/src/services/banglaSpeech.js) |
| Text, location and severity rules | [bengali.js](backend/src/analysis/bengali.js) |
| Department knowledge and scoring | [departments.js](backend/src/analysis/departments.js), [routing.js](backend/src/analysis/routing.js), [catalog.js](backend/src/analysis/catalog.js) |
| Form and saved results | [ComplaintComposer](src/components/ComplaintComposer.jsx), [ComplaintAnalysis](src/components/ComplaintAnalysis.jsx), [ComplaintCard](src/components/ComplaintCard.jsx) |
| API and storage | [routes](backend/src/routes/complaint.route.js), [controller](backend/src/controllers/complaint.controller.js), [Prisma schema](backend/prisma/schema.prisma) |

## Running against a separate database

For a **new empty PostgreSQL database**, copy `backend/.env.example` to `backend/.env`, set the connection URL and a private random JWT secret of at least 32 characters. From `backend` run `npx prisma migrate deploy`, `npm run seed` and `npm start`. For an existing team database, reconcile the baseline schema and add the nullable complaint analysis field through a reviewed migration before enabling the API.

For the separate Vite client, set `VITE_API_BASE_URL=http://localhost:5000/api` in the root `.env.local` and run `npm run dev` at the repository root. Without an override this command uses the legacy hosted API, which may lack the new routes. Use `npm run demo` for the integrated Phase 2 preview.

## Credits

The backend adapts the team's [VoiceDesk API by Badhon Dalbot](https://github.com/badhon-dalbot/voice-desk-backend/tree/ee8f3c5693e9175d219fc81c4e6435053500fc3c) under its [MIT license](backend/LICENSE). The pinned model sources are Md Hasibur Rahman's [Bangla CTC Lite v2.1](https://huggingface.co/Noobbbbb/whisper-small-bn-ctc-lite) (Apache-2.0), [Multilingual E5 Small](https://huggingface.co/Xenova/multilingual-e5-small) and [FLAN-T5 Small](https://huggingface.co/Xenova/flan-t5-small).
