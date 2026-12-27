# How Docodile Invoices looks and moves

Rules for every screen. The tokens are at the top of `src/app.css`.

## Look

- **One thing to press.** The accent (`--primary`: the croc's green in Black, blush pink in Emerald, apricot in Aubergine, aqua in Lagoon) is only for the main action, and for the ring while something is read. What is picked uses ink or `--second`.
- **Tone, not outlines.** Canvas, surface, raised: each a step lighter. No borders round cards, no card inside a card. Fields are wells a step darker, with their name inside.
- **Never white or cream.** The only white is the paper of the invoice itself. Black is how the app starts; the other palettes are a choice in Settings.
- **Colours are chosen, not defaulted.** Black has no blue in its greys, so the croc's green is the one colour that calls. On Emerald the button is blush, the opposite of green, not the usual gold. In both, waiting is lilac, late is coral or orange and paid is green.
- **Corners** get tighter inwards: sheet 32, card 24, inside a card 16, field 14. Buttons are pills.
- **Letters.** Inter, four sizes (.8125, .9375, 1, 1.0625 rem) and one title (1.75). Bricolage Grotesque only for titles and money. Digits are tabular.
- **Status** is an icon and a word, never colour alone.
- **Words** are short and plain. A caveat stands only at the thing it is about.

## Fewer words

A screen is for doing, not for reading. `tests/browser/fresh.mjs` counts the words in sight on each one and fails when they grow back.

- A button says what it does, so no second line explains it. A second line is only for a fact ("10 days late") or a word people may not know ("Proforma").
- Say a thing once. A row says “10 days late”, not that and “Overdue” too. A total that is in the bar is not in the form as well.
- Buttons are one to three words. Empty screens: a title and at most one short line.
- Show what most people need; the rest is one press away behind a tile or a row that says how it stands now.
- What went right waits behind one line (“2 checks passed”). What went wrong is said at once.
- Explanations belong in `docs/user-guide.md`.

## Placement

- Phone: five tabs in a glass bar, the main button just above it, within the thumb. Settings is the small gear on Home.
- Making an invoice fits one phone screen: who, what, total, send. Everything else is a tile under it. A step-by-step version was tried: fewer words a screen, but two more taps on every invoice.
- In an invoice the tab bar gives way to the total beside "Save or send".
- Wide screen: tabs in a rail on the left, the main button in the title bar, menus open beside their button.
- Everything pressed is at least 40 px high, 44 and up for most.
- Notes for yourself sit on the thing they are about, not behind a floating plus.

## No empty screens

`tests/browser/fresh.mjs` measures how much of a screen lies bare under the last thing on it: 15% at most, on a phone, a tablet and a computer.

- What a screen is for grows into the height there is: the place to drop bills, an empty list with its button, the tiles on Home.
- A short list leaves room. Other things to do there come out of their menu as large tiles under it (`room` in `kit.js`, `fit` in `app.js`). A long list takes the room back, and on a wide screen the tiles move beside it.
- Nothing is added only to fill. A tile is always something people do from there.

## The tutorial

- A guide does a whole job on the real screens: a ghost finger on the one thing to press, one short line, Skip and Next. The person's own press moves it on, Next presses for them, and what is dark is out of reach.
- It starts by itself once, for the first invoice. All guides are under Help. A new screen or job gets its steps in `tour.js`.

## Motion

- Pressed every day means instant: the tap answers at once (scale .97, 160 ms) and motion never holds up the next one. A press while things move ends the motion and still counts (`move.js`).
- What was pressed becomes what it opens: a row becomes the invoice, its amount travels to the total, the tab bar becomes the total bar, the small page grows to the whole page. Back plays the other way.
- Screens .38 s, sheets .42 s in and .24 s out, menus .22 and .14 s. Curves `--drawer` and `--out`. Never ease-in, never bounce.
- Sheets can be pulled down by their head.
- Less motion asked for: only fades are left.

## The croc

- Hungry when it wants a file, asleep on an empty list, looking when a search finds nothing. It spits out a file it can't read and bites a tick when an invoice is paid in full.
- While bills are read it eats the person's own picture and the ring closes with the true progress. A job shorter than a third of a second never shows it.
- One croc a screen. Never in the invoice itself.
