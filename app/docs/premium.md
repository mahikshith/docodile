# What makes the app feel premium

Notes for anyone changing the app's screens (`app/ui/`). First what the best consumer apps do, then the rules Docodile follows, then where each rule lives in the code.

## What the best apps do

Looked at: Apple's own apps (Files, Notes, Wallet), Things, Revolut, Arc, Linear on a phone, Google's Material 3 Expressive apps (Photos, Gmail, the Pixel Recorder), Adobe Scan and Genius Scan.

- **They answer the finger at once.** The button moves the moment you touch it (well under 100 ms), not when you lift. Things and Apple's apps shrink a card slightly and darken it while it's held, then spring back when you let go.
- **Motion has weight.** Things move like objects on springs: they overshoot a little and settle, and a flicked sheet leaves at the speed of the flick. Nothing slides at one flat speed.
- **Screens are connected.** What you tapped turns into the next screen (a card grows into the page, a picture into the preview). You never lose your place. Material calls this a container transform; Apple calls it zoom.
- **Depth is layered and quiet.** Surfaces are near-white or near-black neutrals. Elevation is a soft shadow in light and a lighter tone in dark. Colour is rare, so when it appears it means something: Revolut's one coloured card, Linear's one accent.
- **One memorable thing per product.** Revolut's card flip, Arc's colours, Genius Scan's page snapping straight. The rest stays calm.
- **Type has rhythm.** A big display face for the one moment that matters (a total, a title), a plain text face for the rest, and a few steady sizes.
- **Haptics are a vocabulary, not noise.** A light tick when a choice changes, a firmer click for an action, a distinct pattern for success or a problem. Never on scroll, never on a loop nobody touched. Android's own clicks (`performHapticFeedback`) are crisp; a raw vibration feels cheap.
- **Delight without sound.** A small celebration when something is done (Things' checkbox, Duolingo's burst), short and once.
- **Empty and waiting screens teach.** An empty list says what will appear and offers the first step. A long wait shows real progress in words ("Page 3 of 17"), not a spinner.
- **Words are warm and exact.** Short sentences, the real number, plain verbs. "Done. 56% smaller." beats "Operation completed successfully!".

## Docodile's rules

1. **Touch answers in one frame.** Every pressable thing sinks (to 97%, cards to 95.5%, icons to 92%) on pointerdown and springs back with a slight overshoot on release. A ripple starts under the finger where Material expects one. Sliding away or scrolling lets go.
2. **Springs, not timers.** Movement uses the sampled springs in `app.css` (`--spring`, `--spring-bouncy`); leaving uses the emphasized accelerate curve, faster than arriving.
3. **Sheets follow the finger.** They resist being pulled up, dim the scrim as they go down, and on release look at where the flick would land: far enough or fast enough closes, at the flick's own speed; otherwise they spring back.
4. **Connected screens.** A tile grows into its tool's hero (and its icon into the medal), a file's picture grows into its preview, the croc's last page turns into the check. View Transitions where they exist, a plain fade where they don't.
5. **Neutral surfaces, one green.** Surfaces are true greys (`#f7f8fa` light, `#111315` dark). Green is kept for the one primary action on a screen and the brand moments: the scan card on Home, the croc, the finished check.
6. **Groups have their own colour.** Scan is green, PDF coral, Convert indigo, Images violet, Invoices amber: one duotone each, same lightness, so a grid is easy to scan and still calm. Tiles are white paper with the group's colour on the icon and the folded corner.
7. **Depth in two ways.** Light: soft, cool shadows under cards. Dark: lighter tones, no shadows, true neutrals (not green-tinted black).
8. **Bricolage for moments, Inter for reading.** Display type only for titles, the scan card and the result. Everything else is Inter at a few steady sizes.
9. **One memorable thing: the croc.** It chews through your pages while you wait, opens its mouth when you pull Home down, blinks now and then in the app bar, peeks over a page on the welcome. Everywhere else stays quiet.
10. **Real progress, always in words.** The working screen says what is happening with the real number ("Chewing through photo 3 of 17", "Photo 3 of 17", "18%") and a track that fills. Playful first line, exact second line, never a number hidden.
11. **Smooth on cheap phones.** Only transform and opacity move. Each moving part of the croc is its own layer, so the compositor keeps it chewing while an engine keeps the main thread busy. No drop-shadow filters on things that move between screens. Checked at 4× CPU slowdown (`scripts/motion-check.mjs`).
12. **Haptics as a vocabulary.** tick (a choice changed), press (a primary action or a tile), snap (a dragged sheet passes the point of closing, a pull passes the point of refreshing), success, warning, error, thud (a file deleted). Never on scroll or during an animation nobody touched. Android's own tuned clicks through the app's Feel plugin; the Haptics plugin's vibrations if it's missing.
13. **Delight is short and once.** The result: the check draws itself, a burst of paper shards and croc teeth for 0.7 s, the new size counts down to the real one. Nothing loops on a finished screen.
14. **Rare, not constant.** The logo blinks every 5 to 12 seconds at random and only on Home. The scan card's light sweeps once per session. The croc chews only while work is happening.
15. **Reduced motion means calm, not broken.** With the phone's "remove animations" setting: no chewing, no springs, no burst; the croc sits still and the progress still shows in words and the track.
16. **Words like a person talks.** Short, plain, exact, the number kept. No hype, no "AI", no all-caps labels, at most one exclamation mark (there are none). Errors say what happened and what to do.
17. **Empty states teach.** Files: what will appear, where it's kept on the phone, and a first step. Recent: "Nothing here yet. Files you make land here, newest first."

## Where it lives

| Rule | Code |
|---|---|
| Touch, ripple, haptics vocabulary, sheets, snackbar, count-up | `ui/kit.js` |
| The croc: working screen, logo, launch, welcome | `ui/croc.js` |
| Android's tuned clicks | `android/…/FeelPlugin.java` (`View.performHapticFeedback`) |
| Colours, groups, type, springs, layouts | `ui/app.css` (tokens at the top) |
| Container transforms | `kit.named()`, `open.js` (tile → tool), `screens.js` (file → preview), `croc.js` (page → check) |
| Result delight | `jobs.js` `showResult`, `doneSvg`, `burst` |
| Smoothness numbers | `scripts/motion-check.mjs` |

## The croc, in short

Drawn from `website/dist/mark.svg`'s shapes and split at the mouth: the upper jaw (with the eye, the folded corner and three teeth) and the lower jaw (two teeth) hinge at the back of the head, like a real crocodile lifting its skull. A dark mouth with a tongue opens between them.

- **Working:** one bite every 1.15 s. A page slides in from the right, the jaws open, snap shut on it with a little overshoot, the head squashes as it chews, and the page comes out of the back, changed, onto a small pile. Compress: it comes out thinner. Merge: three pages go in, one thick one comes out. Split: one in, two small ones out. Word to PDF and PDF to Word: the badge changes colour. Images to PDF: a photo goes in, a page comes out. Scan: a photo of paper goes in, a straight page comes out, and the croc's eye flashes like a shutter. Sign: the page comes out signed. It blinks every third bite.
- **Finish:** the jaws open in a grin, the eyes turn into happy arcs, and the result page pops out with a spring; that page becomes the check on the result screen.
- **Logo:** a blink now and then, a bite when tapped, jaws opening as Home is pulled down (let go far enough and Recent refreshes).
- **Launch:** the first frame is the splash (the mark in the middle of a `#f7f8fa` screen); the mark then flies into the app bar while Home fades in. Once per launch.
- **Welcome:** the croc rises from behind a page, blinks, and bites the page's edge.

## Only on a real phone

How the haptics feel (each phone tunes its own clicks, and the "Touch feedback" setting can turn them off), how a fling feels on a 120 Hz screen, whether the launch matches the splash on that phone (Android 12 and later show the app icon first), and frame times on a real low-end phone rather than a slowed-down desktop.

## The owner's own rules (mykee, 20 December 2026)

- **Curved edges everywhere, never a straight edge.** Bars float or have rounded corners (the bottom navigation is a floating rounded bar; the top bar has rounded lower corners), cards and tiles are rounded on every corner, and nothing is cut off by a hard straight line.
- **No gimmicks that look machine-made.** No folded "paper" corners on tiles, no decorative zigzag bands, no ornaments that don't help. If a detail is there only to look clever, take it out.
