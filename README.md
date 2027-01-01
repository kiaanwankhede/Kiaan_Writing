# Learn2Write

A calm, reward-based writing app for a young autistic learner who loves pictures.
Built as an **Android app for a Lenovo tablet with a stylus**.

**Fill a notebook-style sheet of one number or letter → see one picture → see and hear its spelling.**

| | |
|---|---|
| **Android app (APK)** | `docs/download/learn2write.apk` |
| **Presentation** (research, design, mock screens, plan) | `docs/index.html`, published with GitHub Pages |
| **The 12 steps** (web page and PowerPoint, one section per step) | `docs/levels.html` · `docs/download/Learn2Write-levels.pptx` |
| **App source** | `app/` (Capacitor project: `app/www` is the app, `app/android` the native shell) |

## What the app does

- **Numbers 1–9 and capital letters A–Z, mixed.** They come in easiest-shape order: straight lines first (1 L T I), then curves, then slanted lines. He starts with three characters. A new one joins once each current one has had 3 sets, with up to five on the early tracing steps at a time.
- **A sheet, then one picture.** Like a school notebook page: a row of three models on top, then rows of three boxes on writing lines. He fills every box with the same character, a star filling for each, and when the sheet is full he gets one picture. Sheets grow with him: 6 boxes (steps 1–4), 9 (steps 5–8) and 12 (steps 9–12); Grown-ups can fix 6, 9 or 12. Each finished box shows his real pencil line, not the neat path, so you can see how he actually writes. Then he sees exactly one picture, with its word in letter tiles, read out and spelled. For a letter, the word starts with that letter (L gives "Lollipop"), and no picture repeats until all for that letter have been seen. For a number, he sees that many of the picture, to count along. There is no picture bank for him to pick from. The library has 614 calm pictures of single everyday objects on plain backgrounds, with at least 10 for every letter; letters with few words of their own (X, Q, Z) also use words that contain the letter, such as box and fox.
- **A step for every character.** Each character moves through its own 12 steps: tracing on a thick road (1–6: smaller, less room, guide fading from arrows to dots to a faint path), a dotted outline (7–8), copying a model with no path (9–10) and writing it from memory when the voice says it (11–12). So "1" can be at copying while "8" is still on the road.
- **The app decides the difficulty.** There is no hurry: a character moves up one step after 4 good sheets (8★ or more). The writing screen and the Grown-ups area show this in percent ("Letter L: 4.2% done · Step 1 of 12 · 50% to step 2"): it moves after every box. A full sheet of good boxes (8★ or more) adds 25%, boxes of 5★ to 7★ add half as much, and poor boxes (under 5★) take away at most 25% a sheet. Staying on the road with no more than one restart is always 8★ or more. A faster pace (2 good sheets) is a Grown-ups setting. It moves down after a set under 4★. In the Grown-ups area you can nudge any character with − and +, or stop the app changing steps.
- **Keeping his interest.** If two writes in a set go badly (very low stars, the path was needed, or three restarts), the set gets easier at once and ends after one more write, so every set ends on a success. The same character never comes twice in a row, and characters not seen for a few days come back.
- **Landscape only.** The app stays in landscape (either way up).
- **The road is the rule.** The grey road he sees is exactly the zone that counts, 12 hundredths of the character's height either side at step 1, narrowing to 7 at step 8. If the pen leaves the road, the character starts again from the green dot. Grown-ups can switch this to Gentle (only when he goes far off).
- **Tracing in whole strokes.** The blue ink only moves forward along the correct path. If he lifts the pen mid-stroke (longer than a 0.3 s bounce) or leaves the road, the character fades and starts again from the green dot. After 3 restarts, "Show me" plays and only that stroke restarts. There are no "wrong" sounds. Grown-ups can relax this rule.
- **"Show me" fades.** The demo plays straight away while a character is new and while the arrows are showing. After that it waits 3–5 seconds so he can start on his own, and in free writing it plays only if he taps it, is stuck for 7 seconds or restarts 3 times.
- **Formed the right way.** In free writing the app checks the shape with the $P point-cloud recognizer, and also that he started in the right place, went the right way and didn't write a mirror image. If not, the path appears and they trace it together.
- **Praise.** When a set is done the voice praises him, or says "All by yourself!" and lights a glowing super star when he used no demo and no help.
- **Stars per character, for you.** Each try is scored 1–10★ from how closely the pen followed the path (compared with the room at his level), minus a little each time it wandered right off or needed "Show me". The Grown-ups area shows each character's average over the last 5 tries, a trend arrow, "Doing well / Needs practice" lists, each character's step, and the recent session history.
- **Stats, for you.** The top of the Grown-ups area shows the last 7, 30 or 90 days, or all time: days practised, writing time, numbers written, pictures earned, average stars and restarts per number, each compared with the period before. Charts show his average stars per day (with the 8★ line), writing time per day and his average step over time; tap a day to see its numbers. A table shows each number's tries, stars, change, how often he wrote it on his own (no demo or help), restarts, wrong-way attempts (backwards or mirror image), time per number and paper rating, and a day-by-day table lists every practice day. Older versions' session history is carried over.
- **Palm guard, with any stylus.** Lenovo-type pens are recognised automatically, so a resting palm is ignored and a ring shows where the pen is hovering. With a simple stylus (one that works like a finger), the app ignores palm-sized touches, and the pen always takes over from a hand that is resting but not writing. The Grown-ups area has a **touch check** pad to see how the pen and his palm are told apart on your tablet.
- **Pen pressure.** With an active pen (one that pairs with the tablet, such as the Lenovo Tab Pen), the app records how hard he presses. The Grown-ups area shows it as light, comfortable or pressing hard, overall and per character. A plain rubber-tip stylus can't sense pressure, and the app says so.
- **Paper practice.** Print a sheet (or save it as a PDF) of his weakest numbers: a model, two dotted copies with start dots, and three empty boxes per row. When he writes on paper, tap **Done on paper** in the Grown-ups area, optionally rate how it looked, and he gets his one picture, just like on the tablet. Paper ratings show next to his tablet stars.
- **Activity log, for diagnosing problems.** The app keeps a list of what happened in each session: sheets, boxes and stars, restarts and why, the line his pen drew, and every touch the app ignored (palm-sized, not on the start dot, and so on). It stays on the tablet; Grown-ups → Logs can save it to Downloads, share it, delete it or switch it off. `node tools/analyze-log.js <file>` prints a summary of progress and likely problems.
- **Safe and private.** Full screen, the back button is ignored on his screens, and the Grown-ups area needs a 2-second press on the gear. Works fully offline. No ads, no accounts, and no data leaves the tablet.

## Road to pencil and paper

1. **Tracing with a stylus** (steps 1–8): guides fade and characters shrink as he masters each one, and pen pressure is measured.
2. **Copy the model, then hear it and write it** (steps 9–12): no path, ending at school-paper size, from memory.
3. **Paper turns:** printable sheets of his weakest characters. When he writes one on paper, a grown-up taps "Done on paper" and he gets his one picture, the same as on the tablet.
4. **Alongside:** real pencil practice, and his OT checking grip and pressure.

## Install on the Lenovo tablet

1. Copy `docs/download/learn2write.apk` to the tablet, or download it from the GitHub Pages site. Version 0.8 is a fresh start: it installs over earlier versions but begins with new stars and steps.
2. Open it and allow installs from that source. Android may warn that it's not from the Play Store; tap *Install anyway*.
3. In Settings, search for **App pinning** and turn it on. Then pin Learn2Write so he stays inside the app.

Every build is signed with the key in `app/android/keystore/`, so a new version installs over the last one whichever computer built it. Versions before 0.11 used a different key: uninstall those once before installing 0.11 or later (this resets his stars).

## Build the APK yourself

You need Node 20+, Java 21 and the Android SDK. Android Studio installs the SDK and asks you to accept its licence.

```bash
cd app
npm install
npm run android:build
# → app/android/app/build/outputs/apk/debug/app-debug.apk
```

Pictures live in `app/www/img/p/` and their words in `app/www/rewards.js`, number and letter shapes in `app/www/letters.js`, and levels, scoring and the shape check in `app/www/app.js`.
After changing anything in `app/www`, run `npm run android:build` again.

To check the screens quickly on a computer: `cd app/www && python3 -m http.server 8000`, then open http://localhost:8000. In a browser, speech uses the browser's own voice.

The steps PowerPoint is built from the steps page and its screenshots: `npm install pptxgenjs`, then `node tools/build-pptx.js`.

## Presentation website (GitHub Pages)

Live at **https://kiaanwankhede.github.io/Kiaan_Writing/**, with the Android app at
**https://kiaanwankhede.github.io/Kiaan_Writing/download/learn2write.apk**.

The site is served from the `gh-pages` branch, which is a copy of the `docs/` folder. After changing anything in `docs/`, commit it and publish with:

```bash
git subtree push --prefix docs origin gh-pages
```

## Credits

- Reward pictures: [Openclipart](https://openclipart.org), public domain, no credit required. 614 pictures for 346 words, each chosen by a picker and approved by a second parent-style reviewer.
- Star and thumbs-up icons: [Twemoji](https://github.com/jdecked/twemoji), CC BY 4.0.
- Fonts: Nunito and Nunito Sans, SIL Open Font License.
