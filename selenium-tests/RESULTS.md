# VoiceDesk BD Selenium results

**15 passed, 0 failed, 0 skipped** on 29 December 2026. The full pytest session took 161.86 seconds.

This run used the citizen demo on the porshi branch in headless Chrome 159.0.8154.113 with ChromeDriver 159.0.8154.112, Python 3.13.5, Selenium 4.55.0 and pytest 9.2.0. Each run starts a temporary PostgreSQL database using PGlite.

| ID | Check | Result | Seconds |
| --- | --- | --- | ---: |
| 01 | Citizen login and dashboard access | Pass | 40.15 |
| 02 | Bengali text entry without character loss | Pass | 1.00 |
| 03 | WAV upload and playable audio preview | Pass | 1.57 |
| 04 | Bengali speech transcription using CTC | Pass | 2.20 |
| 05 | Barishal speech using Whisper and dialect normalization | Pass | 76.81 |
| 06 | Waste classification and category selection | Pass | 1.80 |
| 07 | Location extraction and area field | Pass | 1.66 |
| 08 | Critical severity for a fallen electrical wire | Pass | 1.79 |
| 09 | Roads recommendation and two retrieved sources | Pass | 1.68 |
| 10 | Routing score and automatic routing threshold | Pass | 1.68 |
| 11 | Category, duration, severity, location and intent in the analysis panel | Pass | 1.63 |
| 12 | Submission receipt, tracking number and department assignment | Pass | 2.16 |
| 13 | Mixed complaint flagged for human review | Pass | 2.05 |
| 14 | Edited voice complaint and original transcript after reload | Pass | 4.71 |
| 15 | Empty input, short input and silent audio rejection | Pass | 4.09 |

The timings include fixture setup and teardown. Speech checks used prerecorded synthetic WAV files. Test 05 used the optional regional model. Live microphones, general dialect accuracy, staff review actions and the merged team application are outside this run.

[Run these tests and generate a local report with screenshots](../README.md#selenium-browser-tests).
