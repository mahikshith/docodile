# Design skills

Copied as they are, for sessions that work on the look of Docodile and Docodile Invoices. Nothing here is shipped with the site or the app. What we made of them is in `invoices/DESIGN.md`.

| Skill | From | Commit | Licence |
| --- | --- | --- | --- |
| impeccable | github.com/pbakaus/impeccable | 6e77654 | Apache-2.0 |
| mobile-app-ui-design | github.com/ceorkm/mobile-app-ui-design | 0ad61f0 | MIT by its README; the repository has no licence file |
| frontend-design | github.com/anthropics/claude-plugins-official | c9308d8 | Apache-2.0 |

impeccable is here without its `scripts` folder: its launcher downloads a program and runs it, which a public repository should not do unasked. The guides work without it; its commands (`detect`, `live`, `context`) do not. `npx impeccable` installs the whole thing.
