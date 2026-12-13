# Connectors and API

How Docodile's tools reach AI apps and other software. There are three layers. Only the first one exists today.

| Layer | Who it is for | Where files go | Status |
| --- | --- | --- | --- |
| [Local connector](#1-local-connector-available-now) | Claude Desktop, Claude Code, Cursor, VS Code and other apps that can start a program on your computer | Stay on your computer | **Available now** in [`mcp/`](../mcp/README.md) |
| [Remote connector](#2-remote-connector-placeholder) | claude.ai, Claude Duet, ChatGPT and other apps that only take connectors on the web | Sent to a Docodile server for the length of one job | **Placeholder: not built, not live** |
| [REST API](#3-rest-api-placeholder) | Developers calling Docodile from their own code | Sent to a Docodile server for the length of one request | **Placeholder: not built, not live** |

A few words used below:

- **MCP** (Model Context Protocol) is the common way AI apps call outside tools. A "connector" or "MCP server" is a program that offers tools over MCP.
- **stdio** means the app starts the program on your computer and talks to it through its input and output. Nothing goes over a network.
- **Streamable HTTP** is the way MCP works over the web: the app sends requests to a web address.
- **OAuth** is the "Sign in with…" flow. It lets an app act for you without ever seeing your password.

## 1. Local connector (available now)

The website's own engines, run by Node.js on your computer and offered as 14 MCP tools: list and convert formats (221 routes), extract text, PDF details, merge, split, extract pages, remove PDF metadata, read invoices, invoices to Excel, make invoices and e-invoices, format citations, convert pasted data, and file checksums.

- Files are read only from folders you allow and saved only into them. Nothing is uploaded. Nothing is replaced.
- No network use, except one opt-in: DOI and ISBN lookups for citations, to three named services, when you set `DOCODILE_ALLOW_LOOKUP=1`.
- Pictures, OCR, audio, archives and other jobs that need a browser stay on the website for now.

Setup for each app, every tool with an example, limits and troubleshooting: [mcp/README.md](../mcp/README.md).

## 2. Remote connector (placeholder)

> **Not built. Not live.** This section is a design so the work can be planned. Nothing here can be used yet, and no server exists.

### Why it would be needed

Some apps only accept connectors that live on the web, not programs on your computer. That includes claude.ai in the browser and on phones, **Claude Duet** (Anthropic's proactive agent app, which uses connectors from the Claude marketplace, and those are remote), ChatGPT and other hosts that take remote MCP servers. To reach people there, Docodile would need a server.

### The design

- **Protocol:** MCP over Streamable HTTP at one address, for example `https://mcp.<docodile-domain>/mcp`. The same 14 tools as the local connector, with the same names and schemas, so prompts work the same way in every app.
- **Sign-in:** OAuth 2.1, as the MCP authorization spec asks: the server publishes its protected-resource metadata, the app sends the person to sign in, and the server accepts only short-lived access tokens issued for it. No passwords pass through the AI app. A person can revoke an app's access at any time.
- **Files in:** the app passes a file with the call (inline, encoded in the request) or as a short-lived upload link made for that one call. There are no folders on the server, so the folder rules of the local connector become "only the files sent with this call".
- **Files out:** each result comes back with the answer, inline when small, or as a download link that works once and expires within minutes.
- **Deleted after the call:** files are held in memory (or a private temporary disk wiped at the end) only while the job runs, then deleted. Nothing is kept for training, caching or "history".
- **No storage, no content logs:** the server keeps no copy of files or results. Logs hold only what the website's log holds: the tool, sizes, counts, times and a short error kind. Never names, never contents.
- **One job, one sandbox:** every call runs in its own short-lived, locked-down process or container with no network, so a harmful file can't reach another person's job.
- **Region choice:** people (or their organisation) pick where their files are processed, for example the EU or the US, and files never leave that region.
- **No network from the tools:** the same rule as the local connector. Citation lookups would be a separate, clearly named tool.
- **Honest wording:** the website's promise is "your files never leave your device". The remote connector can't keep that promise, so it must say plainly that files are sent to Docodile's server for the length of the job, and the local connector stays the recommended choice when it's possible.

### What has to happen before it can exist

1. Choose hosting that can run one sandbox per job in chosen regions, and measure cost per job.
2. Build the HTTP transport, OAuth sign-in and the file passing above, reusing `mcp/lib/tools.mjs`.
3. A security review of file parsing on a shared server (a bad file must not be able to harm the server or other jobs), and of the sign-in flow.
4. A privacy policy and terms that describe exactly what is sent, kept and deleted; a data processing agreement for organisations.
5. Accounts and paid plans. Pricing: see [pricing and growth](pricing-and-growth.md).
6. Abuse limits (file size, jobs per minute) that are stated in the docs and in errors.
7. Test with each host: claude.ai, Claude Duet, Claude Desktop (as a remote connector), ChatGPT and at least one other MCP client.
8. Meet each marketplace's or directory's listing requirements (for example the Claude connector directory) and submit.

## 3. REST API (placeholder)

> **Not built. Not live.** The draft is in [api/openapi.yaml](../api/openapi.yaml). Its server address, `https://api.example.invalid`, is a placeholder that can't be reached.

### The design

- **Endpoints mirror the tools,** so what works in a chat works in code:

| Endpoint | Same as tool |
| --- | --- |
| `GET /v1/conversions` | `list_conversions` |
| `POST /v1/convert` | `convert_file` |
| `POST /v1/text` | `extract_text` |
| `POST /v1/pdf/info` | `pdf_info` |
| `POST /v1/pdf/merge` | `merge_pdfs` |
| `POST /v1/pdf/pages` | `extract_pdf_pages` |
| `POST /v1/pdf/split` | `split_pdf` |
| `POST /v1/pdf/clean` | `remove_pdf_metadata` |
| `POST /v1/invoices/read` | `read_invoice` |
| `POST /v1/invoices/excel` | `invoices_to_excel` |
| `POST /v1/invoices` | `make_invoice` |
| `POST /v1/citations` | `format_citation` |
| `POST /v1/data/convert` | `convert_data` |
| `POST /v1/hash` | `hash_file` |

- **Files** go up as `multipart/form-data`. One result comes back as the file itself; several come back as a ZIP. Facts (page counts, invoice fields, warnings) come back as JSON.
- **Auth:** an API key in the `Authorization: Bearer …` header. Keys are made, named and revoked in the account page, and shown once.
- **Limits:** a size cap per file and per request, a cap on pages and files per call, and a rate limit per key. Each limit is returned in the error that hits it, with a `429` and a `Retry-After` header for the rate limit. The numbers are to be set with the hosting costs.
- **Same data rules as the remote connector:** processed in the chosen region, deleted when the response is sent, nothing stored, no content in logs, no producer or date stamped into results.
- **Errors** are JSON: a short code and one plain sentence, like the tools' messages.
- Pricing: see [pricing and growth](pricing-and-growth.md).

### What has to happen before it can exist

The same hosting, sandboxing, security review, privacy terms, accounts and abuse limits as the remote connector (they can share one service), plus API keys, usage metering, a status page and versioned docs generated from `api/openapi.yaml`.
