import type { Stage } from '../scene/renderer';

/**
 * Dev-only OG image capture: renders the current view at 2400×1260,
 * downsamples to 1200×630, overlays the title, downloads og.png.
 * Frame the chapter-4 money shot first, then press "g".
 */
export function captureOgImage(stage: Stage): void {
  const W = 1200;
  const H = 630;

  const prevW = stage.renderer.domElement.width;
  const prevH = stage.renderer.domElement.height;
  const prevRatio = stage.renderer.getPixelRatio();
  const prevAspect = stage.camera.aspect;

  stage.renderer.setPixelRatio(1);
  stage.renderer.setSize(W * 2, H * 2, false);
  stage.camera.aspect = W / H;
  stage.camera.updateProjectionMatrix();
  stage.renderer.render(stage.scene, stage.camera);
  const frame = stage.renderer.domElement.toDataURL('image/png');

  // restore
  stage.renderer.setPixelRatio(prevRatio);
  stage.renderer.setSize(prevW / prevRatio, prevH / prevRatio, false);
  stage.camera.aspect = prevAspect;
  stage.camera.updateProjectionMatrix();

  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, W, H);

    // darken the lower band for the title
    const grad = ctx.createLinearGradient(0, H * 0.5, 0, H);
    grad.addColorStop(0, 'rgba(7,7,13,0)');
    grad.addColorStop(1, 'rgba(7,7,13,0.92)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);

    const mono = 'ui-monospace, "SF Mono", Menlo, monospace';
    ctx.fillStyle = '#8b90a3';
    ctx.font = `600 22px ${mono}`;
    ctx.fillText('MONACO · 2026 · FIA RIGHT OF REVIEW', 60, H - 150);

    ctx.fillStyle = '#eef0f6';
    ctx.font = `700 56px -apple-system, "Segoe UI", sans-serif`;
    ctx.fillText('The 77 centimetres that', 60, H - 92);
    ctx.fillText('took a podium away.', 60, H - 34);

    ctx.fillStyle = '#ff4fc8';
    ctx.font = `700 26px ${mono}`;
    ctx.fillText('v = d / Δt', W - 220, H - 40);

    const a = document.createElement('a');
    a.download = 'og.png';
    a.href = canvas.toDataURL('image/png');
    a.click();
  };
  img.src = frame;
}
