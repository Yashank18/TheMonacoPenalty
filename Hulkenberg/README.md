# Killed by a Stone

An interactive 3D explainer of Nico Hülkenberg's freak retirement at the
**2026 Spanish Grand Prix** (Circuit de Catalunya, Barcelona).

On lap 31 Liam Lawson ran wide at the exit of Turn 12 and put a wheel into the
gravel. With **no contact between the cars**, the flung gravel struck the side
of Hülkenberg's Audi and tripped the **ERS emergency cut-off — the "kill
switch"** — shutting the entire car down. He coasted to the pits and retired:
"a complete switch off and game over." It was not his mistake.

Scroll-driven Three.js story (7 chapters) plus a photo deep-dive on the switch
and an interactive "trip the switch" playground. Vite + vanilla TypeScript, no
framework, no external 3D assets.

## What the kill switch does

Every F1 car carries an emergency electrical cut-off, marked with a white **"E"
in a red circle** — one in the cockpit for the driver, one on the bodywork a
marshal can hit from outside. Flipping it opens the main battery isolation relay
and, in one action:

- **isolates the ~800 V ERS hybrid system** (no high-voltage shock),
- **cuts ignition and fuel** so the engine stops,
- **kills all electronics** — dash, telemetry, hydraulics, brake-by-wire.

It exists for safety: after a crash a marshal must be able to make a hybrid car
instantly inert before touching it. Here, a stone tripped it for no reason.

## Run

From the repository root:

```bash
npm install
npm run dev        # then open http://localhost:5173/
npm test           # kill-switch + coast-physics unit tests (vitest)
npm run build      # production build to dist/
npm run preview    # serve the build
```

## Architecture

- `src/sim/` — pure, unit-tested model: subsystem shutdown cascade
  (`systemsAt`, `powerFraction`, `isFullyDead`) and coast physics
  (`coastSpeed`, `coastDistance`). Zero Three.js imports.
- `src/scene/` — procedural Three.js: the Turn 12 track + gravel trap, a
  deliberately **high-fidelity, fully-structured F1 car** (nose cone, tub,
  multi-element wings, suspension wishbones, halo, detailed wheels, and the
  "E" cut-off decal), the flung-gravel burst, lights, damped camera rig.
- `src/story/` — scroll manager (scrollY → chapter progress) and the director,
  the single module mapping scroll state onto scene + HUD + the kill cascade.
- `src/ui/` — DOM-only: subsystem telemetry HUD, projected 3D labels, verdict
  flash, the "trip the switch" playground. Works without WebGL.

The "Anatomy of the E" deep-dive ships with vector diagrams in
`public/switch/` (`ebadge.svg`, `cockpit.svg`, `isolator.svg`). To show real
photographs instead, drop `ebadge.jpg` / `cockpit.jpg` / `isolator.jpg` into the
same folder — the page prefers the JPG and falls back to the diagram.

Sources for the incident are linked in the page footer.
