# Docodile

Free file tools that run in your browser: PDF, documents, spreadsheets, images, audio, invoices, citations and résumés. Your files are never uploaded. There is no account, no ads and no tracking, and the site works offline once loaded.

- **Live site:** https://mahikshith.github.io/docodile/
- **Redesign preview:** https://mahikshith.github.io/docodile/next/ (the `claude/redesign` branch, published next to the live site so the two can be compared)

## How it keeps files private

Every tool runs on your device. The site's security policy lets the page talk only to itself, plus three public book and article catalogues (Crossref, DataCite, Open Library) used only when you look up a DOI or ISBN. Fonts and libraries are served from this repository, never from other sites. See the [security audit](docs/security-audit-2026-12.md).

## Documentation

| Read this | For |
|---|---|
| [User guide](docs/user-guide.md) | Every tool, step by step, with examples, limits and tips |
| [How the conversions work](docs/conversions.md) | What each route keeps, its limits and how it was tested |
| [Connectors and API](docs/connectors.md) | Using Docodile from Claude and other AI apps |
| [Local connector (MCP)](mcp/README.md) | Setup and every tool, with examples |
| [Website guide](website/README.md) | Running and testing the site |
| [Design notes](docs/ui-design.md) | How the pages are laid out and why |
| [All docs](docs/README.md) | Everything else |

## Run it yourself

```sh
cd website
npm test                                  # the test suite (Node 20+)
npx serve dist                            # or any static file server
```

The site is plain HTML, CSS and JavaScript in `website/dist/`, with no build step.

## Notes

The repository was renamed from whitewash on 4 December 2026. Internal names in the code (storage keys, event names) still say whitewash on purpose, so saved work keeps loading.

Earlier product research (writing clean-up, metadata, watermarks) is in [docs/product-discovery.md](docs/product-discovery.md), [docs/research/](docs/research/repository-audit.md) and [research/](research/README.md). The [implementation roadmap](docs/implementation-roadmap.md) lists what comes next.
