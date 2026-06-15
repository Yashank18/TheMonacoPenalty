import { POWER_SYSTEMS } from '../sim/presets';
import type { SystemStatus } from '../sim/killswitch';

type TripFn = () => void;

/**
 * Interactive: a single button flings the gravel and trips the switch,
 * then the readout counts subsystems falling offline until the car is
 * dead. RESET brings it all back. The director drives the 3D side; this
 * just owns the DOM controls and the live readout.
 */
export class Playground {
  private killBtn = document.getElementById('kill') as HTMLButtonElement | null;
  private resetBtn = document.getElementById('reset') as HTMLButtonElement | null;
  private offlineEl = document.getElementById('pg-offline');
  private statusEl = document.getElementById('pg-status');
  private statusCell = document.getElementById('pg-status-cell');

  constructor(onTrip?: TripFn, onReset?: TripFn) {
    this.killBtn?.addEventListener('click', () => {
      if (this.killBtn) this.killBtn.disabled = true;
      onTrip?.();
    });
    this.resetBtn?.addEventListener('click', () => {
      onReset?.();
      this.reset();
    });
    this.reset();
  }

  /** Live update from the director as the cascade runs. */
  report(states: SystemStatus[]): void {
    const offline = states.filter((s) => s.state === 'offline').length;
    if (this.offlineEl) this.offlineEl.textContent = `${offline} / ${POWER_SYSTEMS.length}`;
    const dead = offline === POWER_SYSTEMS.length;
    if (this.statusEl) this.statusEl.textContent = dead ? 'DEAD · DNF LAP 31' : 'SHUTTING DOWN…';
    this.statusCell?.classList.toggle('penalty', dead);
  }

  reset(): void {
    if (this.killBtn) this.killBtn.disabled = false;
    if (this.offlineEl) this.offlineEl.textContent = `0 / ${POWER_SYSTEMS.length}`;
    if (this.statusEl) this.statusEl.textContent = 'ARMED';
    this.statusCell?.classList.remove('penalty');
  }
}
