import { formatKmh, type TimingResult } from '../sim/timing';

/**
 * The fixed FIA-style timing readout. Pure DOM; the director feeds it.
 */
export class Hud {
  private root = document.getElementById('hud')!;
  private t1 = document.getElementById('hud-t1')!;
  private t2 = document.getElementById('hud-t2')!;
  private dt = document.getElementById('hud-dt')!;
  private d = document.getElementById('hud-d')!;
  private speed = document.getElementById('hud-speed')!;
  private verdict = document.getElementById('hud-verdict')!;
  private lastVerdictClass = '';

  setVisible(visible: boolean): void {
    this.root.classList.toggle('show', visible);
    this.root.setAttribute('aria-hidden', String(!visible));
  }

  setDistance(meters: number): void {
    this.d.innerHTML = `${meters.toFixed(2)}<small>m</small>`;
  }

  /** Pre-crossing state: timestamps pending. */
  reset(): void {
    this.t1.textContent = '—';
    this.t2.textContent = '—';
    this.dt.textContent = '—';
    this.speed.textContent = '—';
    this.t1.className = 'v dim';
    this.t2.className = 'v dim';
    this.speed.className = 'v';
    this.setVerdictPending('AWAITING CAR');
  }

  stampT1(timeS: number): void {
    this.t1.textContent = `${timeS.toFixed(3)}s`;
    this.t1.className = 'v';
  }

  stampT2(timeS: number): void {
    this.t2.textContent = `${timeS.toFixed(3)}s`;
    this.t2.className = 'v';
  }

  /** Live Δt while the car is between the loops. */
  setElapsed(elapsedS: number): void {
    this.dt.textContent = `${elapsedS.toFixed(3)}s`;
  }

  /** Resolve the measurement: show reported speed + verdict. */
  resolve(result: TimingResult): void {
    this.stampT1(0);
    this.stampT2(result.measuredTimeS);
    this.dt.textContent = `${result.measuredTimeS.toFixed(3)}s`;
    this.speed.innerHTML = `${formatKmh(result.reportedSpeedKmh)}<small>km/h</small>`;
    this.speed.className = result.verdict === 'PENALTY' ? 'v red' : 'v green';

    const cls = result.verdict === 'PENALTY' ? 'penalty' : 'ok';
    if (cls !== this.lastVerdictClass) {
      this.verdict.className = `verdict ${cls}`;
      this.lastVerdictClass = cls;
    }
    this.verdict.textContent =
      result.verdict === 'PENALTY'
        ? `PENALTY · +${result.overBy.toFixed(1)} KM/H`
        : 'OK · UNDER LIMIT';
  }

  setVerdictPending(text: string): void {
    this.verdict.className = 'verdict';
    this.verdict.textContent = text;
    this.lastVerdictClass = '';
  }
}
