/** Fullscreen red/green vignette pulse for the kill moment / reset. */
export class VerdictFlash {
  private el = document.getElementById('vignette')!;

  set(state: 'red' | 'green' | 'off'): void {
    this.el.className = state === 'off' ? '' : state;
  }
}
