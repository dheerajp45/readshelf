# Market notes — similar apps / sites

Snapshot for learning and positioning. Not a commitment to copy any product. Updated 2026-11-24.

## Big consumer readers

| Product | Formats (typical) | Sync | Notes for us |
|---|---|---|---|
| **Amazon Kindle** | Mostly Kindle formats; some PDF | Strong Amazon-account sync | Global reading appearance; closed ecosystem; no “upload any EPUB + public API” story |
| **Apple Books** | EPUB, PDF (Apple ecosystem) | iCloud sync | Per-book appearance; closed; no generic webhook platform |
| **Google Play Books** | EPUB, PDF | Google account sync | Global font settings; store-centric |
| **Kobo** | EPUB, etc. | Kobo account | Hardware + store; KOReader users often sideload instead |

## Self-hosted / open-leaning (closest cousins)

| Product | What it is | Overlap with our V1 |
|---|---|---|
| **Codexa** | Self-hosted web/PWA library; EPUB (+ comics/PDF in their engine); bookmarks, 4-colour highlights+notes; cross-device positions; PWA; KOSync; optional BookOrbit | Very close on reader + sync + annotations. We differentiate with **public signup product**, **webhook platform**, **documented public API**, and copyright-safe showcase/catalog — not only self-host |
| **AnthoLume** | PWA EPUB library + activity; KOSync; OPDS; offline SW | EPUB + sync focus; less “full PDF reader + webhooks” pitch |
| **Grimmory** | Browser PDF/EPUB/comics; annotations; progress; device sync (Kobo/OPDS/KOReader) | Similar library+sync; check license/community if studying patterns |
| **epub-browser (server mode)** | EPUB+PDF; accounts; progress/annotations sync; **OpenAPI** + **webhooks** | Strong API/webhook cousin — validates our Phase 8 direction |
| **Papyrus** | Reader spec with annotations/bookmarks/export | Design reference more than a launched clone |

## Other nearby tools

- **Calibre / Calibre-Web** — library management; reading is secondary; not a polish-first cross-device annotation+API product
- **Readwise / Reader** — highlight hub and web reader; strong integrations; different core (ingest from many sources)
- **LiquidText / MarginNote** — deep study annotation (often PDF); usually single-ecosystem, not our webhook-first public web platform

## Positioning takeaway

Many apps do **library + reader + sync**. Fewer combine:

1. Personal PDF **and** EPUB with a strong web UX  
2. Multi-device sync + conflict-aware activity  
3. **Public developer API + webhooks** as first-class  
4. Catalog + showcase with copyright-safe defaults  
5. $0-friendly public web product (not only self-host Docker)

That combo is our wedge — not “nobody else has a reader.”

## What we will not copy blindly

- Store/DRM lock-in  
- Global-only appearance when mixed PDF/EPUB needs overrides (see D026)  
- Features that redistribute user-uploaded book files  
