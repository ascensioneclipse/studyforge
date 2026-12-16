# StudyForge

A free and open-source AI study companion for school students (CBSE, ICSE/ISC, state boards, JEE, NEET, college).
Add your notes, or pick an NCERT chapter, and turn them into eight study tools. Tell it your test date and it plans
about 20 minutes of study for every day until then, ending with a board-style practice paper.

**No accounts and no server-side data.** Everything you add or make is stored in your own browser (IndexedDB).
The only thing that ever sees your notes is the AI model you connect. Run one locally with Ollama and nothing
leaves your computer at all.

## What it does

| | |
|---|---|
| **Add notes** | Notebook photos (handwriting is read by a vision model), PDFs (scanned ones too), YouTube links, class recordings, pasted text, or any NCERT chapter: Science, Maths and Social Science (History, Geography, Political Science, Economics) for Classes 6, 9 and 10, and Physics, Chemistry, Biology and Maths for Classes 11 and 12. You can also type any chapter or topic. |
| **8 study tools** | Video lesson (narrated scenes with diagrams), podcast (two hosts), mind map, quiz, flashcards (spaced repetition), summary notes, practice paper (marked against a marking scheme), oral test (answer out loud, get feedback). Each can cover the whole chapter or one part of it. |
| **Exam prep** | Pick the test date and chapters. You get small daily steps that move learning, then practice, then review, finishing with a full paper. Miss a day and the rest is spread over the days left. |
| **Home** | Countdown to the next test, today's steps, study streak and what you were in the middle of. |
| **Ask** | A tutor chat that uses your own notes, answers in any language (English, Hindi, Hinglish, Tamil, Bengali, Urdu, Marathi, Telugu…), takes photos, PDFs and YouTube links, listens to spoken questions, reads answers aloud, and turns any answer into a quiz, video, flashcards and more. |
| **Past papers** | Photograph a test you sat; only its questions are kept (names, roll numbers and handwriting are left out, and photos are never saved). Practise it as a marked paper. Share papers with classmates as a file and import theirs. |
| **Viva** | A hands-free spoken viva: the examiner asks out loud, listens, notices when you stop talking, reacts to your answer and asks an easier or harder follow-up. Made for phones. Say “repeat”, “skip” or “stop”. |
| **Boards countdown and timetable** | In Class 10 or 12, Home counts down to your board exams. The date is an estimate until you add your date sheet. Make a timetable for any number of days, such as 7, 30, or every day until boards. You pick your hours, session length and day off, and you can mark weak subjects. Every chapter gets learn, revise and practice sessions, with mock papers near the end. Tick sessions off, start one in a tap, or print the plan. No AI or key needed. |
| **Focus timer** | A timer in the sidebar (on Home on a phone) for 15 to 60 minute sessions with breaks. Focus minutes count towards your streak. |
| **Quick search** | Press Ctrl+K or / to jump to any note, lesson, chat, plan or paper. |
| **Look and feel** | Light, dark or match your device; six colours; four text sizes; reading fonts; plain, graph, ruled or dotted paper; animations on or off. A daily quote or study tip in the sidebar. |
| **Your data** | Download a backup, restore it on another device, or delete everything. |

## Android app

Download **StudyForge.apk** from the [latest release](https://github.com/ascensioneclipse/studyforge/releases/latest) and open it on your phone (Android 8 or newer). Android asks you to allow installs from your browser or files app the first time. The app uses the phone's own voice and speech recognition, so the viva works hands-free. Each push to `main` builds a new signed APK with GitHub Actions (`.github/workflows/android.yml`).

The signing key comes from the repository secrets `ANDROID_KEYSTORE_BASE64` and `ANDROID_KEYSTORE_PASSWORD` (alias `studyforge`) when they are set. Otherwise the workflow makes a key and keeps it in the Actions cache; if that cache is ever cleared, the next APK will not install over the old one until you uninstall it, so set the secrets for a permanent key.

To get automatic updates without a store, add `https://github.com/ascensioneclipse/studyforge` to [Obtainium](https://github.com/ImranR98/Obtainium). It installs each new release from GitHub.

The store listing is in `fastlane/metadata/android/en-US`: the title, the descriptions, the icon and phone screenshots. F-Droid repositories such as IzzyOnDroid read it from there.

## Run it

Needs Node.js 18 or newer.

```bash
npm install
```

```bash
npm run build
```

```bash
npm start
```

Open http://localhost:3000, go to **Settings → AI model**, choose a provider and save.

`npm start` runs a tiny helper that serves the app and fetches YouTube captions (browsers can't fetch them directly).
It stores nothing. You can also put the `dist/` folder on any static host (GitHub Pages, Netlify…); then everything
except YouTube import works, and you can paste the video transcript instead.

For development with hot reload: `npm run dev` and open the address Vite prints.

## Choosing an AI model

StudyForge talks to any OpenAI-compatible API, straight from your browser. Your key is saved only in your browser.

| Provider | Private? | Notes |
|---|---|---|
| **Ollama** (on your computer) | Fully private | Start it with `OLLAMA_ORIGINS=* ollama serve`, then `ollama pull llama3.1` and, for reading photos, `ollama pull llama3.2-vision`. |
| **LM Studio** (on your computer) | Fully private | Turn on the local server and enable CORS. |
| OpenAI, OpenRouter, Groq, Google Gemini | Your notes go to that provider | Paste an API key. Presets are in Settings. |

Optional extras in **Settings → Voices and recordings**:

- **Voice model** (for example OpenAI `gpt-4o-mini-tts`) gives podcasts and read-aloud natural voices. Without it, your browser's own voices are used.
- **Speech-to-text model** (for example `whisper-1`, or Groq's `whisper-large-v3`) turns class recordings into notes. Spoken answers in oral tests and Ask use the browser's speech recognition when it exists (Chrome, Edge), and this model otherwise.

Small local models sometimes return broken JSON for the bigger tools (video, practice paper). If that happens,
press **Make again** or use a larger model.

## How it is built

- `src/core/` is the whole "backend", running in the browser: IndexedDB storage (`db.js`), the AI client (`llm.js`),
  reading notes (`ingest.js`, using pdf.js and Web Audio), the study tools and marking (`tools.js`), keyword
  retrieval for the chat (`retrieve.js`), the NCERT syllabus (`syllabus.js`) and an API-shaped router (`local.js`).
- `src/pages/` and `src/tools/` are the React screens.
- `server/index.js` is the optional, stateless helper described above.

## Licence

AGPL-3.0-or-later. Like any AI, StudyForge can make mistakes: your textbook and teacher stay the final word.
