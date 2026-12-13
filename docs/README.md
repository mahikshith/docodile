# The docs folder

What each file here is for. If you just want to use Docodile, you only need the first one.

## For people using the site

| File | What it is |
| --- | --- |
| [user-guide.md](user-guide.md) | **The guide.** Every tool: what it does, how to use it, an example, what you get and lose, and its limits. Also privacy, offline use, troubleshooting, questions and a glossary. Start here. |

## For AI apps and developers

| File | What it is |
| --- | --- |
| [../mcp/README.md](../mcp/README.md) | **The local connector** (available now): Docodile's tools in Claude Desktop, Claude Code, Cursor, VS Code and other MCP apps, on your own computer. Setup, every tool with an example, limits. |
| [connectors.md](connectors.md) | The three layers: the local connector (available now), a remote connector and a REST API (both placeholders, not built), with their designs and what has to happen first. |
| [../api/openapi.yaml](../api/openapi.yaml) | A draft OpenAPI 3.1 description of the future REST API. Not live; its server address is a placeholder. |
| [pricing-and-growth.md](pricing-and-growth.md) | How Docodile can make money without breaking its privacy promise: free tier, supporters, apps, Pro, API and organisation prices, ads, login plan, marketing and the decisions still open. A plan, nothing is charged yet. |

## For people building the site

| File | What it is |
| --- | --- |
| [conversions.md](conversions.md) | How each conversion works, what each route keeps and drops, how it was tested, the traps and the known gaps. Read it before changing any converter. |
| [conversion-model.md](conversion-model.md) | The one block list every document conversion goes through. |
| [ui-design.md](ui-design.md) | How the pages are laid out and why. |
| [security-audit-2026-12.md](security-audit-2026-12.md) | The December 2026 security and bug audit: what the site keeps and sends, what was fixed, what is still open. |
| [validation.md](validation.md) | Records of browser and file checks, with what was and was not tested. |
| [deployment.md](deployment.md) | Notes from publishing the site. |
| [product-discovery.md](product-discovery.md) | The original product research and proposal (October 2026). Plans, not shipped features. |
| [implementation-roadmap.md](implementation-roadmap.md) | The early build order (October 2026). Plans, not shipped features. |
| [research/](research/) | Evidence behind early decisions: benchmark plan, repository audits, watermark notes. |

More research and the copy-writing rules are in the top-level [research](../research/) folder. How to run the site and its tests is in [website/README.md](../website/README.md). Rules for anyone changing the code are in [AGENTS.md](../AGENTS.md).

## Keeping the guide up to date

`user-guide.md` has one entry for every tool card, under the same sections and groups as the site (`website/dist/catalog.js`), each starting with the card's title in bold. A test (`website/tests/guide.test.mjs`) fails if a card, group or section is missing, so any change that adds or renames a tool must update the guide in the same change. Every number in the guide (sizes, page counts, languages) should match the code.
