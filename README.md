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

## Regional Bengali

The optional regional recognizer uses the [Bengali.AI regional Whisper Medium model](https://huggingface.co/bengaliAI/tugstugi_bengaliai-regional-asr_whisper-medium) trained on [Ben-10](https://huggingface.co/datasets/bengaliAI/Ben-10). The [CTranslate2 conversion](https://huggingface.co/IamSanjid/tugstugi_bengaliai-regional-asr_whisper-medium-ct2) runs on CPU through [faster-whisper](https://github.com/SYSTRAN/faster-whisper). The standard recognizer stays available without Python.

To enable regional input on a new machine, install Python 3.11 or newer (tested with 3.13 on Windows) and run the following at the project root. The one-time setup creates an isolated environment under `backend/.cache`, installs the Python dependencies and downloads about 1.53 GB of model files. The installer verifies the weights and configuration files. No API key is needed.

```sh
npm --prefix backend run setup:regional
npm run demo
```

1. In **Report a problem**, choose **আঞ্চলিক বাংলা · Whisper**. Press the microphone, speak, and press stop. The first recording takes longer while the model loads. File uploads also use the selected local model.
2. Play the recording back and compare the text. **একই অডিও দ্রুত বাংলাতেও দেখুন** runs the same clip through the smaller CTC model. Select **এই লেখাটি নিন** to use the alternate wording, or type edits before analysis. The first transcript remains available on the review screen.
3. The two local modes send PCM audio only to the configured application backend. Use the local demo for on-device processing. The server discards the audio after inference. Browser speech is a separate option and may send audio to its provider. The speech worker processes one clip at a time and closes after 90 seconds of inactivity.

The dialect model produces text from sound. Text normalization and routing run only after the citizen requests analysis. Neither recognizer guarantees a verbatim transcription. Verify place names, negations and numbers before submitting.

Try [bridge.wav](backend/tests/fixtures/dialects/bridge.wav) in the citizen form. After **Analyze complaint**, expand **কোন শব্দগুলো বদলেছে?** to compare the transcript with the standard Bengali used for routing. The original wording stays available for correction.

[Dialect rules](backend/src/analysis/dialects.js) match complete words and prefer longer phrases. The [text tests](backend/tests/dialects.test.js) cover spelling, context, names and negation. The ten [synthetic recordings](backend/tests/fixtures/dialects) exercise transcription and routing with colloquial phrases. Measuring performance across accents requires recordings from native speakers.

## Local complaint routing

The [72 synthetic examples](backend/data/complaints.bn.json) cover five departments and OTHER. At startup the [classifier](backend/src/analysis/classifier.js) encodes them with frozen multilingual E5, computes a normalized center per class and combines similarity to the center and nearest example. It never trains on citizen submissions. Longer descriptions are split into short windows, up to 5,000 characters per complaint.

The ranker combines this signal with department examples and local rules. FLAN-T5 checks the selected service against the two retrieved department descriptions. The score is a heuristic. Automatic assignment requires strong evidence, an active mapping, a score of at least 85%, and no detected conflict. Changing the category also triggers review. The server recomputes routing on submission. The receipt shows the saved decision. **My complaints → View details** reopens the analysis.

## Verify

### Selenium browser tests

For a single Python script using basic Selenium commands, run `npm run demo` in one terminal. In another terminal at the repository root, run the command below and enter the port printed by the demo server.

```powershell
.\.venv\Scripts\python.exe selenium-tests/basic_testing.py
```

This opens Chrome and performs 15 sequential checks. The script stops at the first failed assertion and prints each successful check in the terminal. The existing pytest suite below provides independent tests and an HTML report.

The [15 Chrome tests](selenium-tests/test_complaints.py) cover citizen login, Bengali typing, WAV upload, speech transcription, dialect normalization, classification, location, severity, retrieval, routing score, the analysis panel, submission, human review, persistence after reload and invalid input.

Install the frontend and backend dependencies as described above. Use Google Chrome and Python 3.11 or later. Run these commands from the repository root in PowerShell.

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r selenium-tests/requirements.txt
.\.venv\Scripts\python.exe -m pytest selenium-tests -v --html=selenium-tests/reports/results.html --self-contained-html --junitxml=selenium-tests/reports/results.xml
```

Add `--headed` to watch the run. Selenium Manager may download a matching ChromeDriver the first time. The suite starts a separate local demo and discards its temporary database at the end. Chrome uses a temporary profile. The first run needs the speech and analysis models described above.

Open `selenium-tests/reports/results.html` for screenshots and individual results. The regional test uses Whisper when installed and the standard CTC model otherwise. The report records the actual engine for that test. The audio tests upload WAV files and do not require microphone access.

### API, component and routing checks

```sh
npm test
npm --prefix backend run evaluate
npm --prefix backend run evaluate -- --extra
npm run lint
npm run build
```

The [backend suite](backend/tests/phase2.test.js) runs the models, authenticated API and temporary database. [Voice control tests](src/components/BanglaVoiceInput.test.jsx) simulate browser speech and recording events in jsdom. A physical microphone needs browser permission and a separate manual check.

The evaluation scripts use [development cases](backend/tests/routing-cases.json) and [additional examples](backend/tests/routing-extra.json). Both sets are synthetic. They report single-category matches, mixed reports set aside for review, automatic decisions and incorrect automatic decisions. Use separately labeled real complaints before estimating field accuracy.

## Layout

| Area | Entry points |
| --- | --- |
| Voice capture, audio conversion | [BanglaVoiceInput](src/components/BanglaVoiceInput.jsx), [speech](src/services/speech.js), [Bangla CTC](backend/src/services/banglaSpeech.js) |
| Regional speech | [Model setup](backend/scripts/setupRegional.py), [Node service](backend/src/services/regionalSpeech.js), [Whisper worker](backend/src/services/regionalSpeech.py) |
| Text, location and severity rules | [bengali.js](backend/src/analysis/bengali.js) |
| Department knowledge and scoring | [departments.js](backend/src/analysis/departments.js), [routing.js](backend/src/analysis/routing.js), [catalog.js](backend/src/analysis/catalog.js) |
| Form and saved results | [ComplaintComposer](src/components/ComplaintComposer.jsx), [ComplaintAnalysis](src/components/ComplaintAnalysis.jsx), [ComplaintCard](src/components/ComplaintCard.jsx) |
| API and storage | [routes](backend/src/routes/complaint.route.js), [controller](backend/src/controllers/complaint.controller.js), [Prisma schema](backend/prisma/schema.prisma) |

## Running against a separate database

For a **new empty PostgreSQL database**, copy `backend/.env.example` to `backend/.env`, set the connection URL and a private random JWT secret of at least 32 characters. From `backend` run `npx prisma migrate deploy`, `npm run seed` and `npm start`. For an existing team database, reconcile the baseline schema and add the nullable complaint analysis field through a reviewed migration before enabling the API.

`npm run dev` and `npm run demo` both run the integrated local preview. For a separate Vite client, set `VITE_API_BASE_URL=http://localhost:5000/api` in the root `.env.local` and run `npm run dev:frontend`. Without an override the standalone client uses the legacy hosted API, which may lack the analysis routes.

## Credits

The backend adapts the team's [VoiceDesk API by Badhon Dalbot](https://github.com/badhon-dalbot/voice-desk-backend/tree/ee8f3c5693e9175d219fc81c4e6435053500fc3c) under its [MIT license](backend/LICENSE). The pinned model sources are Md Hasibur Rahman's [Bangla CTC Lite v2.1](https://huggingface.co/Noobbbbb/whisper-small-bn-ctc-lite) (Apache-2.0), [Multilingual E5 Small](https://huggingface.co/Xenova/multilingual-e5-small) and [FLAN-T5 Small](https://huggingface.co/Xenova/flan-t5-small).
