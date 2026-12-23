# PENNY Wardrobe — Signature Unfold Intro Animation Design Specification

**Last Updated:** December 2026
**Status:** Implemented
**Component:** [client/src/components/common/SignatureIntro.jsx](../client/src/components/common/SignatureIntro.jsx)
**Motion Library:** GSAP (`gsap` timeline)

---

## 1. Creative Direction

The PENNY Signature Unfold intro is an understated luxury brand opening built around contemporary menswear minimalism:
- **Background:** Warm brand beige editorial field (`#EBE5D9`), with a restrained radial light gradient from `#F5F0E7` to `#CEC4B4` to avoid a flat, empty canvas.
- **Logo Identity:** Preserves the original black PENNY logo (`#222222` charcoal ink) without substituting a redesigned mark, adding decorative illustrations, taglines, slogans, or "WARDROBE" subtext.
- **Focal Discipline:** Clean empty canvas with only the brand mark centered; zero bouncing, spinning, particles, neon glow, excessive blur, or 3D transforms.

---

## 2. Asset & SVG Path Strategy

An audit of the repository (`client/src`, `client/public`, and Git history) confirmed there was no pre-existing vector `.svg` file for the brand mark—only the `810 × 474` transparent RGBA asset [client/public/logo.png](../client/public/logo.png).

To preserve 100% of the original logo's curves, bevels, proportions, and stylized three-bar `E` typography without approximating or redrawing the mark:
1. **Lossless Asset Extraction:** `client/public/logo.png` was sliced losslessly into isolated transparent layers inside `client/src/assets/logo/`:
   - `symbol-1.png` (left C-loop sweeping up into the upper diagonal ribbon)
   - `symbol-2.png` (central diagonal accent stroke)
   - `symbol-3.png` (lower diagonal stem arching into the right P-loop)
   - `wordmark.png` (`PENNY` wordmark with original spacing and proportions)
2. **Continuous Ink Stroke Masks:** Inside `<svg viewBox="0 0 424 264">`, each symbol layer is revealed by its own isolated SVG `<mask>` whose `<path>` traces the exact pixel centerline of that stroke and animates `strokeDashoffset` to `0`. This keeps neighboring strokes cleanly separated across narrow diagonal gaps while leaving the completed symbol 100% identical to `logo.png`.

---

## 3. Choreography & Timing

Target normal total duration: **~2.7 seconds** (`2.5s – 3.0s` target window).

| Stage | Timeline Window | Duration | Motion & Easing |
| :--- | :---: | :---: | :--- |
| **Initial Appearance** | `0.00s → 0.20s` | `0.2s` | Calm warm beige canvas settles before drawing begins. |
| **Phase 1 — Logo Drawing** | `0.20s → 1.10s` | `0.9s` | Three isolated symbol paths draw progressively (`power2.inOut`) with smooth calligraphic overlap (`0.00s`, `0.34s`, `0.48s` inside the phase) while centered in the viewport. |
| **Phase 2 — PENNY Emerges & Slides** | `1.10s → 1.90s` | `0.8s` | `PENNY` emerges directly underneath the symbol (`0.26s`, preserving the original stacked ratio) and physically slides horizontally (`0.54s`, `power3.inOut`) from underneath to the **right** of the symbol while the lockup smoothly centers itself. |
| **Phase 3 — Horizontal Hold** | `1.90s → 2.20s` | `0.3s` | Completed `[ ORIGINAL SYMBOL ]   PENNY` horizontal lockup holds still in the center of the screen. |
| **Phase 4 — Homepage Reveal** | `2.20s → 3.00s` | `0.8s` | Beige overlay and final lockup gently fade away (`power2.out`) while revealing the live homepage and hero photograph behind it. The page scroll resets to the top at reveal. |

---

## 4. Background Loading & Synchronization

The storefront renders and fetches data concurrently behind the `fixed inset-0` intro overlay rather than blocking React mounting:

1. **`ProductProvider` Sync (`isCatalogueLoaded`):** Immediately executes `/api/products`, `/api/categories`, `/api/announcements`, and `/api/size-guides` on initial mount and sets `isCatalogueLoaded = true` once settled (success or error).
2. **Hero Image Readiness:** Once the active hero slide URL is known, `SignatureIntro` waits for the active hero image to decode (`img.complete` / `decode()` / `onload` / `onerror`) and `document.fonts.ready`.
3. **Dual-Condition Gate & Fail-Safe:**
   - If the homepage finishes loading before `2.20s`, the animation completes its natural `0.3s` hold and fades seamlessly into the storefront.
   - If loading is still in progress at `2.20s`, the timeline pauses cleanly on the completed horizontal composition until the homepage is ready.
   - A **5.0s hard safety timeout** guarantees visitors are never trapped behind the intro if a cloud backend cold-starts or a network request stalls/fails.

---

## 5. Navigation, Accessibility & Cleanup

- **Fresh Entry Only:** Controlled in top-level React state inside [App.jsx](../client/src/App.jsx) so it plays on fresh storefront entry (`/`) and never replays during internal SPA navigation (`/shop`, `/account`, `/about`, back to `/`), and never blocks `/admin` routes.
- **Reduced Motion (`prefers-reduced-motion: reduce`):** Bypasses stroke drawing and sliding animations, displays the completed centered horizontal composition immediately, waits for homepage readiness (with a `0.35s` minimum settle and `3.5s` fail-safe), and performs a gentle `0.3s` opacity fade.
- **Cleanup:** Uses `gsap.context()` inside React `useLayoutEffect` with full revert on unmount, restores `document.body` scroll state, and unmounts the overlay cleanly after Phase 4 finishes.
