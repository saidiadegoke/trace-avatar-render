# Changelog

## 0.2.16

- **Thumbnails on a pale colour** keep that colour, with a dark title (0.2.15 darkened the colour for a white one:
  yellow became olive).

## 0.2.15

- **Thumbnails** (`thumbs`, `--thumbs`; always on for a campaign's MP4s): up to three moments of each MP4 to choose from,
  each with the title on the app's own colour (`<out>.thumb-result.jpg`, `-start`, `-main`) and without it (`-plain`), at
  1280×720, 1080×1080 or 1080×1920. Taken from the recorded pages, so no camera move, window or caption is in them, and
  what was blurred while filming stays blurred. `made.json` lists them under `thumbs`; the poster is unchanged.

## 0.2.14

- **`--voice gateway` speaks with `gemini-3.8-flash-tts`** (was `gemini-2.5-flash-preview-tts`, which Google shuts down
  from 30 January 2027). Same voice name (Kore); the reading differs a little. Its answers are WAV files, read as such.
  Cached lines are kept by voice, so a re-render speaks its lines once more.

## 0.2.13

- **Filming starts on a finished page.** Before anything is recorded, `capture` waits for something to see, no requests
  under way and no changes for half a second (`settleMs`, at most 8 s; 0 starts at the load event as before). An app that
  draws itself after it loads no longer opens the video on a white or half-filled page.
- **The cursor is on what the voice is talking about.** Where a line runs long, the video now holds with the cursor and
  the camera already on the step's element (40 ms before it acts; it was 250 ms before, still on the way). A `note` is
  spoken over the note itself: it was spoken before it, so the next line played while the cursor was still elsewhere.
- **No frozen picture under a long line:** with the camera on, a narrated video moves in very slowly (about 1% a second,
  6% at most) wherever the camera would otherwise rest for 1.5 s or more. GIFs and silent videos are unchanged.
- Needs `trace-avatar` 0.1.15.

## 0.2.12 (27 Dec 2026)

- **The scorecard's "smooth" check no longer counts pauses.** The page now says when the cursor or the page is moving
  (`Capture.moving`), and only a gap in the recording while something moves is a jump. Use with `trace-avatar` 0.1.15,
  which keeps the cursor on apps that replace their page as they start.
- **`--captions vtt` turns the player's own bubble off** (as `burn` and `both` did): the words are in the captions file,
  not over the app. The cursor and highlight stay. Without `--captions`, the bubble shows as before.

## 0.2.11

- **Names blurred from the first filming:** `blur: { names: true }` (`--blur-names`) learns people's names from the
  app's own data as it loads (JSON answers, embedded JSON, the saved session): fields such as `first_name`,
  `buyer_name` or a customer's `name`. They're blurred as they first show, whole or after a greeting ("Hi Adaeze").
  A shop or product with the same word stays readable. No AI; nothing is sent anywhere.
- Texts that list several names ("Bisi Ogunleye, Amaka Nwosu") blur each of them.
- **The check:** a white frame while the title card changes to the page isn't a blank screen, and an app's ordinary
  notices (a plan limit, a reminder) aren't errors.

## 0.2.10

- **The scorecard:** each MP4 is measured after it is written, and `outputs[n].score` says what code found:
  each line on its own step's page, the sound in sync (each line heard within 300 ms of its place, the sound the
  picture's length ±50 ms), no still picture over 3 s under a line (cards aside), no jumps over 200 ms while things
  move, the app's body text size in that output (14 px reads well), and loudness (−16 LUFS ±1, peaks ≤ −1 dBTP).
  ffmpeg reads the file (ebur128, silencedetect, freezedetect); no AI. `score: false` skips it. A campaign keeps
  each size's scorecard in made.json (`scores`), with the frames check's findings added (`checkLines`).
- Each step event carries the page's body text size (`text`, CSS px).

## 0.2.9

- **A zoom per shape:** `camera` (and a brand's `camera`) takes `{ zoom, shapes: { "1:1": 1.8, "9:16": 1.2 } }`: each
  output shape zooms by its own amount, from the one capture (1 keeps a shape still). `zoomFor()` is exported.
- **Long trips zoom out:** a move to an action farther than 45% of the page's width (`travel`) zooms out and back in
  instead of panning across the screen, and zooms out early enough for the next shot to arrive before its action.
- **Levelled sound:** narration is levelled to −16 LUFS (true peaks under −1.5 dBTP) and padded with silence, so the
  video decides where the file ends and a last line is never cut. Audio is 48 kHz.
- **Sharper phone videos:** a campaign's 9:16 renders capture at ×3 (1242×2208 for a 414×736 phone), scaled down to
  1080×1920 instead of up from ×2.

## 0.2.8

- **A guide the player refuses fails at once:** a trace the player's format refuses used to throw unseen in the page,
  so a capture waited out its whole timeout for a player that never started. It now fails straight away with the
  player's reason.

## 0.2.7

- **Clipboard in guide videos:** a guide video's browser may read and write the clipboard, as a director's already
  could, so a filmed "Copy link" copies instead of showing the app's "Couldn't copy" message.

## 0.2.6

- **A phone guide per video:** a campaign guide video can carry `phone: { guide, voice? }`, a guide written on a
  phone-sized screen. The 9:16 shape plays it (with its own narration, numbered by its own steps), since a phone
  layout often hides what the wide one shows, such as a menu collapsed behind a button. `checkCampaign` checks it
  like the main guide.

## 0.2.5

- **Auto-blur:** personal data is blurred in the page before frames are taken, for guide and director videos alike.
  `autoBlur: { texts?, patterns? }` in `capture()`, `render()` and `direct()`, `blur` on a campaign video, and
  `--blur-text` / `--blur-patterns` on the CLI. `patterns` blurs e-mails, phone numbers and account-like numbers
  (order numbers, dates and prices don't match); `texts` blurs any element whose text holds one. The page is
  watched, so rows that load later are blurred as they appear. `blurScript`, `patternsIn` and `BLUR_PATTERNS` are
  exported. Blurring is tunable: `patterns: ['email', 'phone', 'account']` picks the kinds, and `strength` (2–24 px,
  default 8) sets how strongly (`--blur-kinds`, `--blur-strength`). `blurKinds` and `blurStrength` are exported.
- **The check:** `checkVideo()` takes frames from a made MP4, flags blank ones in code, and asks an AI about the
  rest with the video's lines beside them. `makeCampaign(c, { check: ai })` runs it per render and writes `check`
  into the made manifest.
- **Refusing switched-off actions:** `refuse: { pay: true }` (capture, render, direct, a campaign video) stops
  paying while filming. Card fields take no input, a form holding one is never sent, and writes to payment
  addresses (`/checkout`, `/payments/…`, `/payouts/…`; not `/paylinks`) are aborted, which fails the render with
  the reason. `isPayment()` is exported.
- The frame check (`--qa`, `runQa`) gains `line-mismatch`, and returns the exact `text` it read for `personal-data`.
  Business and product names aren't personal, and blurred areas are never flagged.

## 0.2.4

- `reroute` (in `direct()` and a campaign's `app`): addresses answered by others while filming, with the address bar unchanged, e.g. `{ "https://api.example.com": "https://demo-api.example.com" }` films a live front end against a demo API. Pages and API calls alike; redirects are followed inside (a redirect handed to the browser would reach the real address). Only what the browser fetches is rerouted. `rerouted(url, map)` is exported.

## 0.2.3

- A director that fails leaves a screenshot of the page it was on: `failShot` in `direct()`; campaigns write `<out>/<render>.failed.png` (and remove a stale one when the render is made again).

## 0.2.2

- A director card that shows the product's address (`card(title, { url: true })`) now records its caption with
  the address ("For more info visit acme.com"), so a video's words (`saysOf`, a catalogue entry's `says`) no longer
  end on "visit". Its spoken line, and the captions file (cards have no cue), are unchanged. `cardCaption()` is
  exported.
- Director videos captured at any size but 1280×800 (phone cuts, and 16:9 when the brand fills it) drew the cursor
  at twice its place: Chrome's screencast sent the frames at 1× though the page was at scale 2. The frame scale is
  now measured from the frames (`frameScale()`, exported), so the cursor and click ring land on what is clicked.

## 0.2.1

- **`fill`**: a brand's `"fill": ["16:9"]` or `--fill <shape>` makes outputs of that shape fill the picture: no window, no
  safe margins. A capture of the same shape (e.g. `--viewport 1280x720`) fills it exactly; another is fitted inside it.
- **Campaigns**: a look that fills 16:9 captures the desktop at 1280×720, so the wide file is the app edge to edge while
  1:1 and 4:5 keep the brand's frame. A look that fills 9:16 captures the phone at 414×736 (exactly 9:16), so the
  tall file is the phone screen edge to edge.
- **Campaigns, 9:16**: captions are a file (`--captions vtt`), like the other shapes, instead of burned in.
- Director videos get `d.app`: the campaign's app, at the address the video shows.

## 0.2.0 (unreleased)

- **Campaigns** (`campaign.json`): a product's marketing videos, made on the real app in every look and shape.
  - `trace-avatar-render campaign check | make | status [campaign.json]`, and `readCampaign`, `makeCampaign`,
    `statusOf`, `rendersOf`, `filesOf`, `endsWithOf`, `saysOf` from code.
  - Per video and look: one desktop capture written as 16:9, 1:1 and 4:5 (captions as a file), and a phone capture
    (390×844) for 9:16 with captions burned in. A video is a guide or a director script.
  - The app: started with `--start` (`app.start`, ready at `app.ready` or when it prints `app.readyText`), put back
    to a known state before each video (`app.reset`: `{ post }` or `{ run }`, with the video's `reset` as its body),
    signed in with `app.storageState` or a session module (`storageStateFor(url, options)`), shown under its public
    name (`app.alias`), with prop folders served at its address (`app.routes`).
  - Looks are named brand files; a look's `endsWith` (or its brand's end card) is what its videos end with.
  - Progress in `<out>/progress.json` while it runs; a run stopped part way carries on (`--fresh` starts over);
    `<out>/made.json` lists what was made. It stops before capturing anything when there's no ffmpeg or the voice
    can't be reached.
- **Director videos** (`direct()`): a script plays a person using the app — `d.scene`, `d.card`, `d.click`,
  `d.type`, `d.hover`, `d.press`, `d.read`, `d.skip`, `d.open`, `d.window`, `d.expect` (with `@playwright/test`) —
  with the cursor drawn on afterwards; narrated, the captions say the spoken lines. Writes `<id>.scenes.json`.
  `lookOptions()` gives finish() options from a brand and the video's flags.
- **Narrated from a script, captions say the spoken lines** (render, `--script`): each step's caption is its line,
  so the captions file and burned-in captions show what is heard (they kept the steps' own words).
- **ffmpeg**: `ffmpeg-static` is an optional dependency, used when there's no `FFMPEG` and no ffmpeg on the PATH.

## 0.1.7 (13 Nov 2026)

- **The clip catalogue, `trace-avatar-catalogue/1`** (`schemas/catalogue-1.json`, also at
  https://traceavatar.com/schemas/catalogue-1.json): a public JSON file of a product's published videos, one entry per
  file and shape, with each clip's own words (`says`), so a scheduler can post it and write about it truthfully.
  - `trace-avatar-render catalogue check <file|url> [--fetch]` checks one: every field, unique ids, burned captions
    with no captions file. With `--fetch` it checks the links too: they answer without cookies, with the right type;
    the captions end within the video; the mp4 is H.264 (with AAC sound when narrated) and starts playing before it
    has all loaded (`moov` first).
  - `checkCatalogue()`, `catalogueId()`, `vttEnds()`, `mp4Head()` in the library.

## 0.1.6 (12 Nov 2026)

- **Cards between scenes** (`Capture.cards` in `finish()`; `withCards`, `cardFrames`): a card shown for its time at a
  moment of the capture, in the title and end cards' look, fading in and out. A narrated card lasts as long as its
  line. For pitch videos: the problem, the result and the ask on cards, between the app's scenes.

## 0.1.5 (12 Nov 2026)

- **Several shapes from one capture**: `--out file.mp4@1:1` (`OutSpec.canvas` in `render()` and `finish()`) gives
  that output its own canvas, over `--canvas`. A 16:9, a 1:1 and a 4:5 cut of one run need one capture, not three
  (found making SpeedyMessaging's campaign videos: three captures took three times as long, and a Do it for me run
  sent three test messages).

## 0.1.4 (11 Nov 2026)

- `--canvas 9:16|4:5|1:1|16:9|WxH` (`canvas` in `render()` and `finish()`): the app is composed onto a picture of that
  shape, between safe margins on the background, for Reels, Stories and feeds.
  - `--width` scales the whole canvas.
  - A phone capture is scaled up to fill a tall canvas, so capture it at `--scale 2`.
  - Burned-in captions are sized to the canvas and sit below the app (above it with `--captions-at top`).
- `--watermark <text>` and `--watermark-at <corner>` (`watermark: text | { text, at, opacity, logo }`): a small
  badge on every frame, the title and end cards included.
  - It is drawn after the camera, so it never zooms.
  - A burned-in caption that would touch it moves clear of it.
- **Cards** take `url` (large, in the card's colour) and `logo` (an image file above the title), e.g.
  `{ "title": "For more info visit", "url": "naijaprices.com" }`.
- `--brand <file.json>` (`brandOf`, `brandFile`): the look in one checked file.
  - It covers canvas, watermark, frame, background, camera, captions, captionsAt, titleCard and endCard.
  - Logo paths resolve beside the file.
  - Flags given on the command line win over it.

## 0.1.3 (11 Nov 2026)

- `--captions-at top|bottom` (`captionsAt` in `render()` and `finish()`): burned-in captions can sit at the top. At
  the bottom they covered the app's own UI when it is low on the page: trace-avatar's Fix this step card, found
  making traceavatar.com's Repair clip.
- Needs trace-avatar ^0.1.14 (was ^0.1.13): `--value` and `--security` are 0.1.14's `values` and `security`. With
  0.1.13 a `--value` was silently ignored, and Do it for me skipped the field (found making a SpeedyMessaging clip).

## 0.1.2 (10 Nov 2026)

- `--navigate` (`navigate: true` in `render()`): when a step is on another page, the renderer loads that page, as the
  app's router would (the player's `navigate`), and the guide carries on there. Without it, a Show me guide that
  crosses pages (Show me never clicks) waited on "Open … to continue" until the render timed out. Found rendering
  DutyCaptain's guides for traceavatar.com, and needed by its nightly guide checks.
- `--security [guards]` and `--value name=text` (`security`, `values` in `render()`): Do it for me's security and
  run-time values, passed to the player (trace-avatar 0.1.14 or later). An upload hand-off no longer writes into the
  step's element.
- trace-avatar ^0.1.13: 0.1.9 typed the first letter of a rich-text field (Lexical) away ("ind the opening hours").

## 0.1.1 (10 Nov 2026)

- `--report <file>` writes one guide's outcome as JSON, whatever the exit code: `{ outcome: 'passed' | 'stalled' |
  'failed', step, reason, message }`. A stall names its step (from 0), why (`not-found` or `until-timeout`) and
  that step's caption, plus `repair` when `--repair` wrote `<out>.repair.json`. For CI jobs that check many guides
  and keep the results (DutyCaptain's guide checks).

- `--repair` fixes a wait whose text changed (`until-timeout`): the texts where it looks and those that showed while
  it waited are scored (code first, `--ai` only when unsure); a fix of `kind: 'until'` goes to `<out>.repair.json`,
  verified by playing again. With no clear winner, a guess (`by: 'guess'`) is offered and kept only when the replay
  passes. `--hide` and `--blur` areas are never offered. Needs trace-avatar 0.1.9 or later.

## 0.1.0 (first release)

- Render a trace-avatar guide to a **GIF** or an **MP4** by playing it on your real app in headless Chromium, in
  Show me or Do it for me (`--allow-perform`). Signed-in sessions with `--storage-state`.
- Long waits are cut (`--max-wait`); a stalled guide fails the render (exit 1, with a screenshot) so docs GIFs that no
  longer match the app fail CI; masked fields only ever get dots; guides that cross full page loads keep playing.
- Polish: a browser frame, a camera that zooms in on each action, burned-in or VTT captions and chapters, a poster,
  title and end cards, `--hide` and `--blur`.
- AI (only with `--ai`; DeepSeek first through a gateway, or OpenAI-compatible, or your own `provider.js`): `--qa`
  (a visual check of frames), `--alt`, and `suggest` / `apply` for captions, waits, a title and narration lines.
- Narration in the MP4 (`--voice`: a gateway's Gemini speech, OpenAI-compatible speech, macOS `say`, or your own
  `voice.js`), with holds so speech never talks over an action, and a cache by voice and text.
- Repair (`--repair`): a step that can't find its element is matched to what the page shows now (code first, AI only
  when unsure), re-recorded, and verified by playing the guide again; fixes go to `<out>.repair.json` for `apply`.
- `render()` from code, with `RenderError` (and its screenshot).
