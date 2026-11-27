# Music Maker Lap Harp Converter

Implementation handoff for Railway · November 27, 2026

> **Prompt for the implementing LLM:** Use this document as the build spec. Inspect the repository and follow its conventions if it already exists. Otherwise, create the Vue + TypeScript app described below. Build the song search, card generator, and Railway deployment package. Deliver a runnable app, a starter catalog people can print from, test fixtures, and a README covering catalog maintenance, local setup, Railway deployment, and printer calibration. Work independently of provider accounts or physical hardware using cleared music and provisional geometry. Report which provider exports, deployed checks, and physical print checks you verified.

## 1. Product goal

Turn a melody from MuseScore, Hooktheory, or another compatible file into a printable card for the **15-string Music Maker lap harp**. The player slides the card underneath the strings and follows a line connecting the notes in playing order. A printed note’s vertical position must match the physical string. A faithful melody, clear rhythm cues, and accurate printing are the release criteria.

**Primary workflow:** search by title or artist in the web app, click **Create card** on a ready song, review the arrangement, then print or download the card. This flow works without an account or file upload for every ready song. Include a playable starter catalog on launch and support adding approved MuseScore and Hooktheory material through the same catalog. The first release supports one melody at a time, vector PDFs on US Letter, and optional local MusicXML/MIDI imports. Schedule PDF and photo recognition and polyphonic arrangements after the core flow is working.

## 2. Source strategy

Choose by **quality of the available melody**, then by file format. A clean Hookpad melody track is a better input than a MuseScore piano arrangement that buries the melody in chords.

| User finds | App guidance |
|---|---|
| A MuseScore lead sheet, vocal line, flute part, or separated melody with MusicXML | Prefer this route. Import `.musicxml`, `.mxl`, or validated MusicXML `.xml`. It can preserve measures, rhythms, parts, and voice labels. |
| A Hooktheory TheoryTab with a clear melody or riff | Open the playable tab, check which sections and melody are available, and use the supported Hookpad MIDI export when the entry and account allow it. Hookpad 3 documents MIDI export under Producer. Prefer a melody selection or separate melody track where available. |
| A MuseScore score with MIDI or native MuseScore download | Import the MIDI directly. If the download is `.mscz` or `.mscx`, open it in MuseScore Studio and export MusicXML before importing. |
| A PDF-only listing | Show that the first release needs MusicXML/MIDI and help the user find another arrangement or export. |
| A song with no usable score | Offer manual note entry as a follow-up feature. For a riff, a user-made MIDI transcription is an immediate workaround. |

Use two kinds of results in **Find a song**. Show ready entries first and visibly distinguish external listings:

| Result | What it means | Action |
|---|---|---|
| **Ready to print** | The catalog contains a reviewed melody and the app has permission to distribute the data and printable adaptation. | **Create card** loads the melody directly into the app. |
| **External score** | A curated link or documented provider search result points to a possible source. Availability, coverage, and export access depend on the entry and account. | **Open source** shows provider instructions. The user can return and **Import file** if they obtain a usable export. |

Seed at least five ready entries using original music and recognizable public-domain tunes with newly authored melody files and documented provenance. Include a mix of simple and multi-card arrangements. Add manually verified external listings for the example artists when available. Offer a provider search link for unmatched queries and preserve the query when the user returns. Treat pasted provider URLs as optional provenance and allow only supported HTTPS hosts. When provider links are unavailable, ready songs and local imports continue to work.

**Provider integration.** Use the ordinary export UI for source acquisition in the first release. Hooktheory’s public Trends API provides chord data. A MuseScore or TheoryTab listing, account subscription, or downloadable score does not by itself establish rights for this app to host the melody or serve printable arrangements. Publish provider-derived ready entries when you have a documented source and permission for distribution and printable adaptations. Verify whether a provider or publisher agreement covers both. An approved provider API/feed can later add new search results or usable scores, with the same distinction between external and ready entries. The first release needs no provider credentials.

Use these as discovery and smoke-test targets. Record download options, song or section coverage, any account requirement, available melody parts, and conversion results if an authorized export is accessible. Moving a modern song into the one-click flow requires a usable export and documented permission for public distribution and printing.

| Artist | Source to try |
|---|---|
| King Gizzard & the Lizard Wizard | [Hooktheory artist page](https://www.hooktheory.com/theorytab/artist/king-gizzard-and-the-lizard-wizard) for “Dirt” or “Beginner’s Luck.” [MuseScore’s “The River”](https://musescore.com/user/11150986/scores/6253509) supplies a solo piano case that may need melody selection. |
| Charli XCX | [Hooktheory artist page](https://www.hooktheory.com/theorytab/artist/charli-xcx) for “Apple” or “360.” [MuseScore’s “Apple”](https://musescore.com/user/90375058/scores/26471392) links to alternative arrangements, including a vocal lead sheet. |
| Pretty Lights | No suitable export was confirmed in the two providers. [GoTabs](https://www.gotabs.com/pretty-lights) is a reference for a possible hand transcription of “Yellow Bird” or “Something’s Wrong.” |

## 3. User flow

1. **Find a song.** Open on a single search box with a “Ready to print” browse list. Match titles, artist or composer names, and aliases. Show the arrangement, available section, and source beside each result. Provide an empty state with provider links and an optional file import.
2. **Create card.** A ready result opens the preselected melody and recommended transposition. For imported files, list parts and voices for MusicXML or tracks and channels for MIDI. Show labels, pitch range, and note counts. Let the user hear a short preview and trim the selection to a riff or chorus by measure or beat.
3. **Fit to the harp.** Show the recommended transposition, alternatives, unsupported notes, and any edits. Show the original and adapted melody in playback. Allow a user to substitute a playable pitch, restore it, or explicitly turn an event into a rest of the same length.
4. **Preview the card.** Show the note path, string guides on demand, page numbers, and page breaks. Keep the editor usable by keyboard and on a phone.
5. **Print.** Offer **Print card** to open the generated PDF in a printable view, plus **Download PDF** for devices where the user needs to open or share it into a PDF viewer first. Default to the verified Music Maker profile when it is available, with an option to select a custom profile. The PDF and print view show instructions to use landscape at Actual Size / 100%. Cut out the card and slide it under the strings. An unverified profile can export a clearly labeled alignment test.

## 4. Architecture and data

Use **Vue 3, TypeScript, and Vite** for the client. Serve the production bundle and catalog from a single lightweight Node service on Railway. Use pure TypeScript modules for transformations, a maintained MIDI parser such as `@tonejs/midi`, a bounded ZIP reader for MXL, and a PDF library such as `pdf-lib`. Verify library versions and APIs during implementation. Use the Web Audio API for a simple synthesized pluck and an SVG UI for precise card drawings. Keep parsing, playback, and rendering separate. Use a single layout result for SVG and vector PDF so both agree. Generate cards and parse user-imported files in the browser. Persist calibration profiles in local storage with JSON export/import for portability.

```text
src/import/       MusicXML/MXL and MIDI → normalized score
src/catalog/      catalog types, search, and result actions
catalog/          reviewed manifest and cleared melody assets
src/music/        part selection, transposition, note overrides, playback timing
src/harp/         validated pitch and geometry profiles
src/layout/       printable pages, timing marks, path, cut outline
src/export/       vector PDF from the layout result
src/components/   source picker, melody review, calibration, card preview
tests/fixtures/   original melodies and small format edge cases
server/            production static server and health endpoint
```

Use an internal model with explicit units. Store note starts and durations as rational quarter-note beats, with MIDI ticks normalized by pulses per quarter note. Preserve the raw beat values when applying visual spacing. Use stable event IDs so pitch edits can survive changes to page layout. Keep durations and source coordinates available for diagnostics.

| Record | Essential fields |
|---|---|
| Score | Title, source name/URL, parts, tempo events, meter events, measure boundaries, import warnings |
| Note event | Stable ID, starting beat, duration, sounding MIDI pitch, part/voice, optional source measure/position |
| Rest | Start and duration, explicit or derived from melody gaps |
| Mapping | Event ID, source pitch, transposition, target pitch/string index, resolution status |
| Harp profile | Model label, ordered list of 15 MIDI pitches, outline polygon in mm, two measured points per string, insertion orientation, calibration status |
| Catalog entry | Stable arrangement ID, work ID, title, artist/composer, aliases, section, source provider, source URL, availability, and optional approved melody asset URL |

**Catalog implementation.** Keep the initial catalog in a versioned manifest and publish a small search index with the app. Search on the client using case-insensitive, punctuation-insensitive, accent-insensitive tokens. Rank exact title/artist matches ahead of partial matches within each availability group. Group alternate arrangements by work ID so users can pick the version they want. Load the selected ready arrangement’s normalized melody JSON on demand, validate it against the score schema, and use the same conversion pipeline as local imports. Store each ready entry’s source, rights basis for the underlying work and arrangement, and any attribution requirements in a reviewed record. Add a build check for unique IDs, valid references, supported external URLs, and the presence of reviewed provenance for every bundled melody. External results can share the index with ready entries, with no melody asset attached. Document how a maintainer adds a ready or external entry and redeploys. This design uses the Git repo and requires no database for launch.

**Import details.** Support standard PPQ MIDI format 0 and 1. Read tempo and time signatures when present, group notes by track/channel, and exclude percussion from melody suggestions. Reject unsupported timing modes explicitly. For MusicXML, first support `score-partwise`. Handle divisions, pitches and accidentals, rests, ties, chords, and backup/forward for voice and staff timing. Use sounding pitches for transposing instruments when transposition is specified. Preserve meter and pickup length. Resolve MXL’s score via `META-INF/container.xml`. Limit file size and decompressed output, accept known content types, and parse XML without external entities or network access. Common repeats can follow in a second pass. For unsupported repeats, navigation marks, unpitched notes, microtones, or other constructs that change interpretation, show a clear warning and offer the supported written-order excerpt when possible. Make simultaneous pitches visible and require an explicit choice if the selected voice still contains chords.

## 5. Map pitches to strings

The target tuning spans two octaves on a G-major pitch collection. From lowest to highest the offsets from the bottom string are `[0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24]`. Store the lowest absolute MIDI pitch in the model profile after checking the instrument’s octave with a tuner. A provisional pitch reference is acceptable for the demo if it is labeled. Keep pitch order and physical top/bottom orientation separate.

1. Filter the score to the selected monophonic melody and keep gaps and timing. Merge contiguous tied segments into a single pluck.
2. Evaluate every whole-semitone shift capable of landing at least one selected pitch on the harp. Compute a per-note mapping and counts for exact matches, unavailable pitch classes, and pitches outside the two-octave register.
3. Rank shifts by playable note count, then by mapped duration, then by smallest absolute shift. Apply a stable tie break. Show original pitch as an option if it differs from the recommendation.
4. Map each playable pitch through the profile’s exact MIDI-pitch lookup. Keep unmatched notes highlighted by ID and measure. Offer exact-pitch-class octave reassignment only as an explicit edit. Flag the resulting register jump for preview.
5. Update playback and printing from the same edited timeline. Require resolution of unmatched notes before exporting a playable card. Preserve timing when converting a note to a rest. Keep the source melody unchanged for comparison.

The harp’s fixed strings cannot reproduce arbitrary chromatic notes, wide leaps outside its register, or microtonal pitches. For the first app, adapt a recognizable section before trying to arrange a whole song.

## 6. Card geometry and printing

The manufacturer’s downloadable tuning-card PDF has a 752 × 464 point page, or approximately 10.44 × 6.44 inches. It fits geometrically on US Letter landscape. The PDF is a starting reference for alignment. Release the default profile after checking a factory **song card** or the physical harp, since the tuning PDF’s page dimensions alone do not establish the song card’s usable extent and printer clearance. Draw the app’s own outline and guides from measurements.

1. Scan or trace an original song card alongside a ruler. Record the cut polygon, insertion direction, and where the seated card stops. With the reference card seated, determine where all 15 string centerlines cross two well-separated positions in the card’s playable region. A physical overlay marked at two positions gives the same data. Verify which line is the lowest string with a tuner.
2. Store dimensions in millimeters with the origin at the upper-left of the card’s bounding box. Validate finite coordinates, 15 ordered and noncrossing string positions across the playable span, and a nondegenerate outline. For a note assigned to string `i` at horizontal position `x`, interpolate its vertical position along string `i` between the two measured points. Prevent extrapolated placements outside the playable span.
3. Export one card per **792 × 612 pt** Letter landscape PDF page. Convert millimeters using `72 / 25.4` and invert the Y axis for PDF coordinates. Check content against the printer’s usable margins. If the full outline clips, allow a calibrated shorter outline if it still seats and reaches all 15 strings, or offer larger paper or tiled output at the same scale. Keep string spacing fixed.
4. Lay out notes in order with minimum spacing for adjacent marks. Use beat spacing and explicit rhythm cues for held notes and rests. Break at measure boundaries when possible and within an overlong measure with a continuation marker when needed. Connect note centers across strings on the same card, and mark rest gaps, start, end, and card number. A sustained note crossing a card boundary should still represent a single pluck.
5. Export a first-print calibration page with a 100 mm bar, a cut outline, and two marks per string. Put instructions outside the cut outline where safe. Print at Actual Size / 100%, measure the bar, cut the card, and check both ends of every string guide. As an initial QA target, require the bar to measure within 1 mm and guide centers to align within 1 mm while seated. Record the printer, model, and measured deviations. If the printer clips or rescales the output, adjust margins or paper size and reprint the test.

## 7. Railway deployment

1. Commit a multi-stage Dockerfile, lockfile, and `.dockerignore`. In the build stage, use a supported Node LTS version, run `npm ci`, validate the catalog, and build with `npm run build`. The runtime stage serves the built bundle and catalog via `npm start`. Use the production Node server for deployed traffic, with the same runtime command available for local verification.
2. Bind the service to `0.0.0.0` on Railway’s injected `PORT`. Use a local default such as 3000. Serve `GET /healthz` with HTTP 200 after the built index and catalog manifest are readable. Return an error if a named catalog file is missing. Serve SPA route fallbacks for page routes and return 404 for missing assets or unknown service paths. Set immutable caching on hashed bundles, and revalidate the HTML and catalog manifest.
3. Connect the GitHub repo in a Railway project and create one service from the app directory and production branch. Confirm the service builds from the Dockerfile. Set the healthcheck path to `/healthz` in Railway service settings and generate a Railway public domain. Document the service root, tracked branch, variables, and domain setup in the README.
4. Before a release, run type checks, catalog validation, core tests, and a built-container smoke test. After deployment, check `/healthz`, load the HTTPS public URL, search for a ready song, create its card, and inspect the downloaded PDF’s page size. Test the printable view on desktop and at least one mobile browser. Verify that an external-only result leads to the right instructions and that an unmatched query still offers an import route.
5. Update the catalog through Git and redeploy through the same service. If a release breaks the main flow, revert the release commit and redeploy. Keep the catalog and all other runtime assets in the build. Card generation and imported files stay local to the browser. Saved calibration persists across deploys on the same domain.

## 8. Build sequence and acceptance

| Milestone | Deliver and verify |
|---|---|
| **1. Search to PDF** | Search a starter catalog, pick one of at least five ready songs, and create and download its vector Letter PDF without an account or upload. Add print controls, editable card geometry, and the alignment test. Label provisional geometry clearly. |
| **2. Provider results and imports** | Add external song results and provider instructions. Import a MuseScore Studio MusicXML export and a multi-track MIDI. Add MXL, track previews, and range trimming. Validate messages for unreadable input and unsupported formats. |
| **3. Conversion and review** | Prove a clean transposition fits, an unavailable pitch stays flagged, and a user edit updates preview, playback, and PDF. Confirm playback handles rests, tempo changes, ties, and repeated plucks. |
| **4. Railway and print checks** | Build and run the production image, perform the Railway smoke test on the public URL, and check a card on a real Music Maker harp. Record alignment measurements. |
| **5. Modern song trials** | Try one King Gizzard selection and one Charli XCX selection where an export is accessible. Record format, melody quality, how many notes needed adaptation, and whether the song can move from external to ready. Track provider access and physical confirmation separately from automated results. |

Automate fixtures for a MusicXML file with two voices and a tied note across a barline, a MIDI file with percussion and a melody track, a melody that needs transposition, an unplayable chromatic note, and an excerpt that spans multiple cards. Check PDF page dimensions, the distance between calibration marks, note center positions on sloped string lines, and that page breaks preserve order and include each pluck exactly once. Run browser tests for both search → ready result → PDF and external result → file import → PDF. Include an empty result and a missing catalog asset to verify that the app shows actionable messages.

The software is ready to deploy when the starter catalog can be searched and printed from a production build, both structured file types pass the conversion flow, and a maintainer can add a song without changing application code. Confirm the Railway URL separately once deployed. Claim verified Music Maker fit after the physical calibration above. The release can add particular modern songs to the ready catalog when their source files and permissions are confirmed. After release, add manual note entry and PDF/photo recognition with an editable note review step. Audiveris is a candidate for converting scanned notation to MusicXML.

## Reference links

- Manufacturer and original alignment reference. [Music Maker Lap Harp](https://musicmakerlapharp.com/) · [Official tuning-card PDF](https://europeanexpressions.online/wp-content/uploads/2020/05/tuning-card-for-music-maker-lap-harp.pdf)
- Hooktheory’s source catalog, export guide, and documented API scope. [TheoryTab](https://www.hooktheory.com/theorytab) · [Hookpad 3 User Guide](https://www.hooktheory.com/hookpad-3-user-guide) · [Trends API](https://www.hooktheory.com/api/trends/docs)
- MuseScore’s hosted catalog and desktop interchange formats. [MuseScore sheet music](https://musescore.com/sheetmusic) · [MuseScore Studio Handbook](https://handbook.musescore.org/file-management/opening-and-saving-scores) · [File formats](https://musescore.org/en/handbook/3/file-formats)
- Railway setup and service requirements. [Quick start](https://docs.railway.com/quick-start) · [Dockerfiles](https://docs.railway.com/builds/dockerfiles) · [Healthchecks](https://docs.railway.com/deployments/healthchecks) · [Port binding](https://docs.railway.com/networking/troubleshooting/application-failed-to-respond)
- Optical music recognition for a later phase. [Audiveris](https://github.com/audiveris/audiveris)
