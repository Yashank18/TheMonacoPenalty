import { POWER_SYSTEMS } from '../sim/presets';
import type { SystemStatus } from '../sim/killswitch';

/**
 * Car telemetry panel styled like a garage status board. Instead of a
 * timing readout it shows every electrical subsystem going dark once the
 * kill switch trips. Rows are generated from POWER_SYSTEMS so the data
 * table stays the single source of truth.
 */
export class Hud {
  private root = document.getElementById('hud')!;
  private rowsEl = document.getElementById('hud-rows')!;
  private statusEl = document.getElementById('hud-status')!;
  private rows = new Map<string, HTMLElement>();

  constructor() {
    for (const sys of POWER_SYSTEMS) {
      const row = document.createElement('div');
      row.className = 'hud-row';
      row.innerHTML = `<span class="k">${sys.label}</span><span class="v ok">ONLINE</span>`;
      this.rowsEl.appendChild(row);
      this.rows.set(sys.key, row.querySelector('.v') as HTMLElement);
    }
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('show', visible);
    this.root.setAttribute('aria-hidden', String(!visible));
  }

  /** All systems live, status nominal. */
  reset(): void {
    for (const v of this.rows.values()) {
      v.textContent = 'ONLINE';
      v.className = 'v ok';
    }
    this.setStatus('RUNNING', false);
  }

  setStates(states: SystemStatus[]): void {
    for (const { system, state } of states) {
      const v = this.rows.get(system.key);
      if (!v) continue;
      const off = state === 'offline';
      v.textContent = off ? 'OFFLINE' : 'ONLINE';
      v.className = off ? 'v dead' : 'v ok';
    }
  }

  setStatus(text: string, dead: boolean): void {
    this.statusEl.textContent = text;
    this.statusEl.className = dead ? 'verdict dead' : 'verdict';
  }
}
