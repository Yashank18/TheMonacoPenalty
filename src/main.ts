import './style.css';
import { Stage, webglAvailable } from './scene/renderer';
import { buildWorld } from './scene/world';
import { mountFallback } from './scene/fallback';
import { Director } from './story/director';
import { Hud } from './ui/hud';
import { VerdictFlash } from './ui/verdictFlash';
import { LabelLayer } from './ui/labels';
import { Playground } from './ui/playground';

const canvas = document.getElementById('scene') as HTMLCanvasElement;

if (!webglAvailable()) {
  mountFallback(canvas);
  new Playground(); // pure-DOM inquiry still works
} else {
  const stage = new Stage(canvas);
  const world = buildWorld(stage.scene);
  const hud = new Hud();
  const flash = new VerdictFlash();
  const labels = new LabelLayer();
  const director = new Director(stage, world, hud, flash, labels);

  new Playground((speed, dist, onResolve, onDone) =>
    director.startDrive(speed, dist, onResolve, onDone),
  );

  hud.reset();
  stage.onFrame(({ dt, elapsed }) => director.update(dt, elapsed));
  stage.start();

  // dev-only: press "g" to download an OG-image capture of the current frame
  if (import.meta.env.DEV) {
    window.addEventListener('keydown', async (e) => {
      if (e.key !== 'g') return;
      const { captureOgImage } = await import('./dev/ogCapture');
      captureOgImage(stage);
    });
  }
}
