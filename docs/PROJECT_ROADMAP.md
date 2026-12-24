# CozyPixels engineering roadmap

## Product and codebase snapshot

CozyPixels is currently four related deliverables: an Astro/React website, an
Express catalog API, a Tauri desktop app, and a browser new-tab extension. The
wallpaper files and generated catalog are shared inputs, while each client has
its own runtime and release path.

The first cleanup pass addresses problems that make day-to-day development and
releases unreliable:

- API search previously removed punctuation before matching, and pagination
  silently ignored partial or malformed parameters.
- The backend test script was a placeholder, so there was no repeatable API
  regression check.
- SEO metadata used the Vercel hostname even though Astro and the sitemap name
  `cozy-pixels.vercel.app` as the canonical site.
- Setup documentation referred to the wrong Astro development port.
- The repository held about 2.6 GB of public wallpaper assets. Many large PNG
  and JPEG files had no size cap, while production clients already loaded images
  from jsDelivr.

## Delivery plan

### Phase 1 — Correctness and contributor baseline

- [x] Make API search literal and validate search/pagination parameters.
- [x] Add an executable backend test command and request-level regression tests.
- [x] Align page metadata with the configured canonical domain.
- [x] Correct local setup and feature documentation.
- [ ] Add a root-level check command that runs frontend build/lint, backend tests,
  desktop tests, and extension syntax checks without requiring release signing.

**Exit criteria:** documented setup works from a clean checkout, and every
production-facing package has at least one reproducible validation command.

### Phase 2 — Catalog and release reliability

- [x] Add a repeatable, metadata-preserving wallpaper optimizer with dry-run,
  4K dimension caps, and unchanged animated assets.
- [x] Keep wallpaper directories out of Vercel deployment payloads and publish
  sitemap image URLs through the existing CDN.
- [x] Verify converted-image metadata and report files retained for unsupported
  metadata or decoder warnings.
- [x] Verify regenerated catalog and sitemap against the optimized collection.
- [x] Make catalog and sitemap generation deterministic and verify the
  catalog in CI.
- [x] Add CI checks for frontend, backend, desktop, and extension changes.
- [x] Document versioning, signing secrets and the release steps in the README.

**Exit criteria:** a pull request cannot publish a broken catalog or an
unvalidated package; release steps are repeatable by a second maintainer.

### Phase 3 — Runtime resilience

- [ ] Define shared API and catalog response contracts for the web, desktop, and
  extension clients.
- [ ] Add explicit loading, offline, empty, and recoverable-error states to each
  client where missing today.
- [ ] Review image cache limits, refresh behavior, and cleanup on desktop and
  extension storage.
- [ ] Verify desktop wallpaper-setting behavior on each supported operating
  system and document unsupported environments.

**Exit criteria:** network/storage failures are visible and recoverable, and
each supported platform has a documented smoke-test checklist.

### Phase 4 — Product quality

- [ ] Audit keyboard navigation, focus handling, contrast, reduced motion, and
  screen-reader labels across the website and desktop app.
- [ ] Measure gallery load performance on a representative low-end device and
  reduce unnecessary image/network work.
- [ ] Add an issue template and a concise contribution guide for bug reports,
  feature requests, and wallpaper attribution/removal requests.

**Exit criteria:** accessibility and performance checks have explicit baselines,
and user-reported issues include the information needed to reproduce them.

## Working principles

1. Make one phase-sized change at a time; keep client-specific behavior in its
   own package unless there is a verified shared contract.
2. Keep wallpaper artist attribution and removal requests part of the content
   workflow.
3. Do not commit credentials, signing keys, or machine-specific files.
4. Require a focused test or build for each touched package before merging.
