# Development

Aurora Universal is a Firefox extension written in JavaScript and CSS, with a Rust software wallpaper renderer compiled to WebAssembly. The XPI builder also derives shadow owner selectors from the bundled stylesheets.

## Build

Install Python 3.9 or later, Rust 1.85 or later, and Node.js with npm. Run these commands from the project root to include the Firefox pixel tests.

```sh
rustup target add wasm32-unknown-unknown
npm ci --prefix release/studio
npm exec --prefix release/studio -- playwright install firefox
python scripts/build_xpi.py
```

Check for `Firefox shadow clipping checks passed`. Load the resulting XPI from `build/` in Firefox using **Load Temporary Add-on** at `about:debugging#/runtime/this-firefox`. Building first generates the shadow selectors and compiles the wallpaper renderer. Loading the raw manifest skips those steps.

The renderer uses the Rust standard library and no external crates. The builder includes runtime files, bundled assets, locales, and license notices. Documentation, launch media, local work, and development tools stay outside the XPI. File ordering, line endings, permissions, and ZIP timestamps are normalized for reproducible builds with the same Rust compiler.

Keep packages in `build/` and local receipts, backups, and captures in `work/`. Both are ignored by Git. Release copy and promotional sources live in `release/`.

## Architecture

| Location | Responsibility |
| --- | --- |
| `manifest.json` | Permissions, resources, and script load order |
| `modules/aurora/sites.js` | Site registry and feature capabilities |
| `modules/aurora/adapters/` | Native surfaces, routes, composers, and controls |
| `modules/aurora/preferences.js` | Shared defaults and normalization |
| `modules/aurora/startup.js` | Early preferences and background mounting |
| `modules/aurora/wallpaper-renderer.js` | Shared visibility, size, and lifecycle for wallpaper workers |
| `modules/aurora/wallpaper-worker.js` | Offscreen rendering and compositor bitmap presentation |
| `modules/aurora/wallpaper-frame.*` | Extension-origin worker ownership, isolated from website worker policies |
| `modules/aurora/*-painter.js` | Northern Lights and Deep Ocean worker entry points |
| `modules/aurora/ocean/` | Shared procedural artwork for Deep Ocean and the scenic gallery |
| `rust/wallpaper/` | Northern Lights software rasterizer |
| `modules/aurora/central-observer.js` | Shared incremental page observation |
| `modules/aurora/material.js` | Native paint ownership |
| `modules/aurora/text-frost.js` | Readability over overlapping text |
| `modules/aurora/orchestrator.js` | Feature lifecycle and update scheduling |
| `modules/message-queue.js` | Conversation-scoped queued messages |
| `popup.html`, `popup.js`, `popup.css` | Toolbar settings |

Content scripts load at `document_start` in dependency order. The background mounts as soon as preferences arrive and moves into the body when available. The shared observer discovers native surfaces incrementally. Masking and message queues load only when enabled.

Northern Lights evaluates a continuous radiance field over a quiet star field. Two broad auroral curtains retain soft cyan, mint, and violet emission with unequal bends and slowly shifting brightness. A richer deterministic star field and blue horizon give the sky depth. The lower scene is only a barely perceptible mountain and forest silhouette. All terrain uses the same near-black blue, no illuminated facets, softly feathered edges, and baked alpha from 10 to 22 out of 255. Never restore opaque terrain, bright mountain faces, or high-contrast tree outlines. The transparent WebP foreground and composite thumbnail share this low contrast. The landscape always occupies the lower viewport and is included in live theme previews and the composite thumbnail. A single viewport-covering triangle replaces the former folded mesh, so no sheet intersections or tessellation edges enter the image. The field uses a shared 64 KB deterministic noise texture and stable sub-LSB dithering to reduce contour banding. The Canvas fallback evaluates the same field and reconstructs it with filtered interpolation instead of drawing polygon strips. Both renderers cap resolution and frame rate, pause when hidden or outside the viewport, honor reduced motion and disabled animations, and release resources when the background is replaced. Theme previews use the same renderer at a smaller drawing resolution. Intrinsic feathering does not depend on the motion blur setting. Regenerate only its bundled startup artwork with `python scripts/generate_theme_art.py --theme northern-lights`. No video is bundled or downloaded.

Settings edits use `preferences.save` with the target website ID. Websites inherit the shared baseline unless a setting has a different website override. The existing `siteAppearance:<id>` records retain sparse differences for appearance, behavior, and privacy controls. Glass style and transparency form one setting, as do a background source and its uploaded media key. Old complete appearance records resolve as differences without changing the stored data during installation.

The popup initially selects the active website. Edits from this initial view update inherited values together and preserve existing overrides. Manually selecting a website targets its own settings. Matching the shared value removes an override, and when all websites match, that value becomes their shared baseline. No sharing preference or switch is used. The background serializes edits and removes redundant overrides. Startup, runtime updates, quick settings, onboarding, and keyboard shortcuts use the same resolver. The popup opens a native file picker and stores uploaded media under immutable local keys with the selected site and edit scope. Aurora activation, website enablement, onboarding state, and the already website-specific model map remain global bookkeeping.

Glass uses one clear-to-dim range in the popup, quick settings, and onboarding. `preferences.glassAmount` and `glassPatch` invert the saved transparency value for the left-to-right control while preserving existing settings. `glass-control.js` shares native range behavior, a circular glass thumb, and an unfilled track between glass intensity and background blur. Surface fill and border interpolate continuously. Clear tint is 1.5%; dim tint remains translucent at 22–28%. The popup has no full-pane backdrop blur over its background. Popup changes preview on open sites while dragging and persist on commit. Still-image and glass blur use `backgroundBlur`, defaulting to 50px. Videos, GIFs, and all animated presets use `motionBackgroundBlur`, defaulting to 0px. The existing blur control edits the selected background kind without overwriting the other value. Loaded local media determines its kind before the control is synchronized. Website glass keeps its own image/glass blur value while moving background media stays sharp. The theme gallery uses the website renderer in a reduced viewport, so its image crop, layers, and motion scale together. Gallery previews keep a fixed 50px image blur before viewport scaling and no added motion blur, independently of saved settings and live blur adjustments. These values belong to the preview surface and have no user preference. The native website viewport and responsive image sources are unchanged. The legacy appearance value is retained for saved-setting compatibility only and does not switch background or material styling at the midpoint. All Universal packages use `aurora-universal@pigeonlabs`, including local development builds. Legacy Aurora has a separate identity and version history. Never reuse its ID or compare its versions with Universal. The builder rejects that legacy ID, and release preparation uses the manifest identity. Keep normal automatic updates enabled for Universal.

Dawn preserves the original abstract procedural design, cloud contours, and diffuse lighting field. Its color ramp passes through violet, orchid, rose, and apricot instead of mixing purple directly into pale peach. The original illumination field blends toward warm apricot instead of screening toward white. The unchanged cloud field carries lavender shadows, orchid midtones, and rose-peach highlights, keeping color separation soft without washing the whole cloud bank into grey-pink. Do not add a literal sun, realistic sky imagery, or new cloud layers. Its deterministic noise stream preserves the original cloud shapes independently of which other themes are generated. Regenerate its full-size layers, composite preview, and thumbnails with `python scripts/generate_theme_art.py --theme dawn`.

## Working rules

Deep Ocean uses one preset key, `__deep_ocean__`. The `deepOceanVariant` preference selects Passage, Canopy or Drift. Missing and invalid choices resolve to Passage. The preset and variant share the same website override. Switching away retains the selection, and all three use the existing motion blur setting.

The popup and first-run setup use the picker in `modules/aurora/deep-ocean.js`. The selected variant drives the wallpaper, live theme thumbnail and palette. The three small swatches are still frames. The gallery at `proposals/scenic/index.html` uses the same drawing functions and keeps its own copy of the previous ocean for comparison.

Regenerate the first frames and swatches with `python scripts/generate_theme_art.py --theme deep-ocean`. This optional artwork step uses NumPy, Pillow and Node with `@napi-rs/canvas` available to the build script. It invokes the worker painter at time zero and encodes lossless WebP. The XPI build uses the checked-in assets directly.

Northern Lights and Deep Ocean draw in dedicated workers. The worker imports only the active ocean variant. Its seeded water layers are composed once per size and reused while plants, wildlife and light move. The worker presents frames through transferable bitmaps, pauses while hidden, respects reduced motion and stops on replacement or disable. Keep raster work off the website thread.

**Preserve native geometry.** Glass changes fill, tint, transparency, border color, shadows, and backdrop blur. Website shape, spacing, typography, icons, and hit areas remain native. Focus mode and cinema width are separate features with separate settings.

ChatGPT's outer footer paint owner is the direct parent of `[data-thread-scroll-footer]`. Its CSS-module class is unstable. The shared scroll-edge layer clears this parent's fill and both pseudo-element fills, including the native black gradient and solid bottom strip, while preserving their geometry and the nested composer material. Keep the non-inheriting scroll-edge marker on this owner so material discovery cannot restore its page decoration as glass.

ChatGPT Settings uses one glass owner per layout. The standard layout paints on `.app-shell-left-panel`. The page-surface layout paints on the outermost `.sidebar-navigation`, which also owns the native start-side corner radii and can lack `data-sidebar-navigation-root`. Clear the other backplates so the selected owner sees the wallpaper. The Settings layer precedes generic shell styling in the important cascade.

Gemini's `chat-window > .lm-glow` is an empty decorative layer. Its `::before` paints a masked radial color field and its `::after` paints the bloom using `glow_mask.svg`. Task mode changes the color field through `.is-remy-mode`. The `geminiBloom` preference defaults to false and appears only in Gemini's toolbar and quick settings. Edits save to Gemini's site record. The root bloom attribute restores native paint when enabled. Otherwise clear both pseudo-element backgrounds only while Aurora is active. Preserve their native geometry and leave shared accent tokens intact.

Gemini's `chat-spark-toggle` uses an opaque surface token in the segmented row's native alpha mask. Keep that token opaque within this row and supply glass fill directly to its existing moving selection. The selected button stays transparent above this single paint owner. The row, channel, and custom-element button hosts are layout planes. Do not add outer shadows, shared rails, wrapper blur, or a second selection fill. Preserve native masks, corners, sizes, spacing, and slider motion.

Inline editors share native paint discovery across every adapter. Replacement editors resolve their existing field or form separately from the bottom composer and user-message glass preference. Only their live branches observe paint changes. ChatGPT Health, Study, Learn, Plugins, and Skills classify existing painted, edged surfaces within their section, including CSS-module cards. Generic surface utilities must not be cleared globally before paint ownership is measured. Only identified application layout planes and square sticky page headers reveal the wallpaper directly.

Aurora casts website surface shadows in a pointer-transparent top layer per document. Use the shared `--aurora-cast-*` variables for outer paint and keep inset edges and native focus rings in the surface rule. The variables are transparent paint markers. The compositor reads the winning marker and draws the shadow from the native visual bounds relative to its paint plane. Keep portal positioning in measured coordinates. If an implicit popover anchor fails to resolve, it can leave the detached ink at the viewport origin. The XPI builder indexes owner selectors from their CSS declarations and rejects outer website shadows that bypass the compositor. For material styles injected into embedded documents or shadow roots, pass the style's owner selector to the same compositor. Disabling Aurora removes the detached layer.

ChatGPT paints detached shadows that scroll in native scroll-content coordinates. Gecko moves the surface and its shadow together during compositor scrolling. The native scrollport clips viewport overflow.

ChatGPT user-message bubbles use the transparent `--aurora-cast-message` marker. Keep the outer shadow on the first safe scrolling layer above message and card clips. A positioned transcript can itself be inside a clipped wrapper. In that case use the outer layer or the viewport fallback in `modules/aurora/glass-shadows.js`. An automatic overflow value alone does not establish a scroll range. Keep native hit areas, scroll boundaries and foreground viewers intact. Keep live backdrop filters off Aurora-painted message surfaces, including generated cards and code blocks.

**Recurring shadow regression.** Check the blur outside all four edges when changing stacking, scrolling, masks, glass styles or rendering performance. The XPI builder rejects local bubble shadows and marker overrides. With Node, Playwright and its Firefox browser installed (`npm install --no-save --package-lock=false playwright`, then `npx playwright install firefox`), the builder also runs `scripts/check_shadow_clipping.cjs` against the packaged CSS and renderer before replacing the XPI. A pixel failure blocks the build. A warning about missing tools means only the static checks ran.

**Share page work.** Use the existing observer. New branches, changed state, and changed text have distinct update paths. Do not rescan unchanged conversations. Keep DOM reads together, coalesce material writes, and yield expensive overlap discovery in bounded slices.

**Respect lifecycle.** Hidden tabs retain pending changes until visible. Disabling Aurora stops observers and restores owned changes. Background replacements keep the active media until the new source is ready.

**Protect drafts.** Queue work belongs to one conversation. Navigation or disabling clears pending work. Use native send controls, prevent duplicate submissions, and pause uncertain sends for explicit retry.

**Keep data local.** Preferences use browser storage. Uploaded media stays local. Page capabilities determine which settings appear. See [Privacy](PRIVACY.md) for the data flow and network exceptions.

## Releases

Run `python scripts/prepare_release.py` to build the XPI, source archive, press kit, and checksums locally. Release tooling reads the version and extension ID from `manifest.json`.

Create tags, push changes, submit to Mozilla, or publish releases only when explicitly requested. Live UI acceptance belongs to the user's testing pass. Limit automated checks to critical startup or installation requirements when necessary.
