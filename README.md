# Harpify

Harpify turns a melody into a vector PDF for the 15-string Music Maker lap harp. Search the six starter arrangements, or import MusicXML, compressed MusicXML, or MIDI. Review the melody, preview its sound, and print the cards on US Letter paper. Imports, melody edits, audio, and PDF generation run in the browser. A custom calibration is saved locally on the current origin.

## Local setup

With Node.js 24 LTS (24.12 or newer) installed, start the development server.

```sh
npm ci
npm run dev
```

Build the app and start the Node service used on Railway.

```sh
npm run build
npm start
curl -fsS http://localhost:3000/healthz
```

Open `http://localhost:3000`. The development server prints its own URL. The production server binds to `0.0.0.0` and uses `PORT` if set.

## From a score to a card

- **MuseScore** — Prefer a lead sheet or a clearly labeled melody part. Download MusicXML or MIDI from the listing if your account offers it. For `.mscz` and `.mscx`, open the file in MuseScore Studio and export MusicXML. [MuseScore Studio handbook](https://handbook.musescore.org/file-management/opening-and-saving-scores)
- **Hooktheory** — Choose a TheoryTab section with a clear melody. Open it in Hookpad and use its MIDI export if the entry and your account allow it. Hookpad 3 lists MIDI export as part of Producer. [Hookpad 3 export guide](https://www.hooktheory.com/hookpad-3-user-guide#exporting)
- **Review** — Choose a part and voice or a MIDI track and channel. Trim by measure or zero-based quarter-note beat. Resolve overlapping notes by choosing a pitch at each onset, then compare **Original** and **Harp version**. Replace out-of-range or unavailable pitches or make them rests. A PDF requires at least one playable note and a resolution for every unsupported note.
- **Print** — Open **Print card** or download the PDF into a PDF viewer. Choose US Letter, landscape, and Actual Size / 100%. Cut along the outline and use the insertion edge indicated on the page. Follow the path left to right. Each filled dot is one pluck. A number at a dot gives its duration in quarter-note beats, with one beat implied. Dashed segments marked **R** are rests.

MusicXML import reads `score-partwise` scores and uses written order for repeats and navigation. MIDI import supports PPQ formats 0 and 1 with percussion excluded from melody selection. Input files are limited to 5 MB and MXL expanded contents to 16 MB. PDF and photo recognition are outside this release.

## Calibrate the harp and printer

The bundled profile assumes a G3–G5 tuning and uses provisional geometry, with every song PDF marked **DEMO**. Use the factory song card or your physical harp to measure a custom profile before using the PDFs to play. The manufacturer’s tuning card is an alignment reference. [Official Music Maker tuning card](https://europeanexpressions.online/wp-content/uploads/2020/05/tuning-card-for-music-maker-lap-harp.pdf)

1. Trace a factory song card, record its insertion edge, and measure the cut polygon in millimeters from the top-left of its bounding box. Seat the reference card and mark where each of the 15 string centers crosses two well-separated horizontal positions. Verify the lowest string and octave with a tuner.
2. Open **Calibrate**. Enter the outline one `x, y` pair per line. Enter the 15 MIDI pitches from lowest to highest and two left-to-right points per string, using the same origin. Set the printer margin. If the outline clips, use a shorter measured outline only if it still seats correctly and reaches every string.
3. Download **Alignment test** and print it at Actual Size / 100%. Confirm the 100 mm bar measures 99–101 mm. Cut and seat the sheet and measure both guide marks on all 15 strings. Adjust for clipping or scaling and reprint if any guide center differs by more than 1 mm.
4. Record the harp model, printer, measured scale bar, and largest observed guide error. Mark the check complete and **Save profile**. Export or import the profile as JSON to reuse the measurements in another browser. Confirm printer alignment again when changing printers or settings.

## Maintain the catalog

Edit [catalog/manifest.json](catalog/manifest.json). Use a unique arrangement `id` and share the same `workId` across alternate arrangements of a song. Add title, artist, aliases, section, and provider. The client searches these fields and groups versions by work.

- A ready entry points to an approved normalized score in `catalog/melodies/`. Document the underlying work, rights to distribute the transcription and create printable adaptations, and required attribution in `provenance`. The six starter files are newly authored transcriptions of public-domain melodies or original studies. Their sources and rights are recorded per entry.
- Use the same import pipeline to prepare a normalized score with `node server/normalize-score.mjs path/to/score.musicxml > /tmp/arrangement.json`. The score schema is defined in [src/music/score.ts](src/music/score.ts). Beats are reduced `[numerator, denominator]` pairs in quarter-note units. Review the title, choose the monophonic melody and excerpt to bundle, and move the reviewed JSON into `catalog/melodies/`. IDs must be unique within the score. The first pitched part is selected when the card opens.
- For an external entry, include a supported HTTPS source link and a brief note about available sections or parts. Set `availability` to `external` and omit `asset`. Check linked pages for changes before each release.

Run `npm run catalog:check` and `npm run build`, then verify search and PDF export for any added songs. Catalog changes ship with the app through the same Railway deployment.

## Deploy to Railway

Use a single service connected to the GitHub repository. Set the service root to `/` and the production branch to `main`. Railway will use the root [Dockerfile](Dockerfile) and [railway.toml](railway.toml). The build runs `npm ci`, validates the catalog, checks types, and builds Vite. The runtime uses `npm start` and Railway’s injected `PORT`. No database, provider credentials, or additional variables are required. [Railway Dockerfile guide](https://docs.railway.com/builds/dockerfiles)

Verify the service uses `/healthz` as its healthcheck. Generate a public domain under **Networking** and check the HTTPS URL and `/healthz`. Search a ready song, review a local import, and download a Letter landscape PDF. Catalog files travel with the build and health checks fail if a listed ready asset is missing. For rollback, revert the release commit and redeploy the production branch. [Railway healthchecks](https://docs.railway.com/deployments/healthchecks)

## Verification

```sh
npm run build
npm test
npx playwright install chromium webkit
npm run test:browser
```

The browser suite uses the built Node service in desktop Chromium and iPhone-sized WebKit. It covers catalog search, audio controls, the PDF print view, provider instructions, local imports, note edits, calibration, and recovery from a missing asset. The core tests cover MusicXML ties and voice timing, MIDI percussion and tempo, transposition, calibration scale, and PDF geometry.

The local production build and both browser suites passed. A physical harp fit, a live Railway URL, and the Docker image smoke test still need verification. Run the container smoke check on a machine with Docker.

```sh
docker build -t harpify .
docker run --rm -p 3000:3000 harpify
curl -fsS http://localhost:3000/healthz
```

### Source trials

| Source | Public listing checked | Export and conversion |
| --- | --- | --- |
| MuseScore Studio 4.7.7 | Original Harpify chromatic study, exported from Studio as MusicXML. | Imported in both test browsers. A playable pitch substitution resolved the chromatic note and produced a Letter PDF. |
| Hooktheory, King Gizzard & the Lizard Wizard | **Beginner’s Luck** lists a verse and chorus. **Dirt** lists a verse. | MIDI export depends on account access. No modern-song export or conversion was verified. |
| Hooktheory, Charli XCX | **Apple** lists a verse and chorus lead-out. **360** lists a chorus and instrumental. | MIDI export depends on account access. No modern-song export or conversion was verified. |
| MuseScore, King Gizzard & the Lizard Wizard / Charli XCX | **The River** is listed as solo piano. **Apple** is listed as a piano arrangement. | The public listing metadata identified the arrangements. Format access and conversion for these listings remain unverified. |
| Pretty Lights | No compatible export was confirmed. | Search suggestions and local import remain available. |

Public provider pages can change. The current external URLs are recorded in the manifest. The release plan is in [documentation/music-maker-harp-build-plan.md](documentation/music-maker-harp-build-plan.md).
