# How Docodile Invoices looks and moves

Rules for every screen. The tokens are at the top of `src/app.css`.

## Look

- **One thing to press.** The accent (`--primary`, gold in Emerald) is only for the main action, and for the ring while something is read. What is picked uses ink or `--second`.
- **Tone, not outlines.** Canvas, surface, raised: each a step lighter. No borders round cards, no card inside a card. Fields are wells a step darker, with their name inside.
- **Never white or cream.** The only white is the paper of the invoice itself.
- **Corners** get tighter inwards: sheet 32, card 24, inside a card 16, field 14. Buttons are pills.
- **Letters.** Inter, four sizes (.8125, .9375, 1, 1.0625 rem) and one title (1.75). Bricolage Grotesque only for titles and money. Digits are tabular.
- **Status** is an icon and a word, never colour alone.
- **Words** are short and plain. A caveat stands only at the thing it is about.

## Placement

- Phone: five tabs in a glass bar, the main button just above it, within the thumb. Settings is the small gear on Home.
- In an invoice the tab bar gives way to the total beside "Save or send".
- Wide screen: tabs in a rail on the left, the main button in the title bar, menus open beside their button.
- Everything pressed is at least 40 px high, 44 and up for most.
- Notes for yourself sit on the thing they are about, not behind a floating plus.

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
