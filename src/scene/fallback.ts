/**
 * No-WebGL fallback: swap the canvas for a styled gradient backdrop.
 * All copy, stats and the playground math are pure DOM and keep working.
 */
export function mountFallback(canvas: HTMLCanvasElement): void {
  canvas.remove();
  const bg = document.createElement('div');
  bg.id = 'fallback-bg';
  document.body.prepend(bg);
  document.getElementById('hud')?.remove();
}
