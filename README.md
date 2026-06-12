# 77 Centimetres

An interactive 3D explainer of the Monaco GP 2026 pit-lane speeding penalty fiasco —
how F1 measures pit lane speed with timing loops and a transponder (`v = d / Δt`),
and how a 77 cm error in one configured distance falsely convicted five drivers
before the FIA rescinded Pierre Gasly's penalties and restored his podium.

Scroll-driven Three.js story (6 chapters) plus an interactive "run your own
stewards' inquiry" playground. Vite + vanilla TypeScript, no framework.

## Run

```bash
npm install
npm run dev        # local dev server
npm test           # timing-math unit tests (vitest)
npm run build      # production build to dist/
npm run preview    # serve the build
```

## Before deploying

Replace the `https://example.com` placeholder origin in the OG/Twitter meta tags
in `index.html` with the production URL, then validate the share card
(e.g. opengraph.xyz). `public/og.png` is the pre-rendered 1200×630 share image.

## Architecture

- `src/sim/` — pure timing math (`computeTiming`), zero imports, unit-tested.
  The whole story in two lines: the car physically takes `real ÷ speed` seconds;
  the system reports `configured ÷ time`.
- `src/scene/` — procedural Three.js scene: pit lane, Alpine F1 car, glowing
  timing loops, dimension-banner overlay, damped camera rig. No external assets.
- `src/story/` — scroll manager (scrollY → chapter progress) and the director,
  the single module that maps scroll state onto scene + HUD.
- `src/ui/` — DOM-only: FIA-style HUD readout, projected 3D labels, verdict
  flashes, playground controls. The playground works even without WebGL.

Facts per the FIA right-of-review decision: configured loop distance 2692 cm,
laser-scanned 2615 cm, limit 60 km/h. Sources linked in the page footer.
