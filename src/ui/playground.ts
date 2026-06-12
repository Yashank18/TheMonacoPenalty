import { computeTiming, formatKmh, type TimingResult } from '../sim/timing';
import { MONACO } from '../sim/presets';

export type DriveHandler = (
  trueSpeedKmh: number,
  configuredDistanceM: number,
  onResolve: (r: TimingResult) => void,
  onDone: () => void,
) => void;

/**
 * The interactive stewards' inquiry. Pure DOM — works even when WebGL
 * is unavailable (the math IS the demo). When a 3D drive handler is
 * provided, DRIVE also animates the car through the trap in real time.
 */
export class Playground {
  private speedInput = document.getElementById('pg-speed') as HTMLInputElement;
  private distInput = document.getElementById('pg-dist') as HTMLInputElement;
  private speedOut = document.getElementById('pg-speed-out')!;
  private distOut = document.getElementById('pg-dist-out')!;
  private driveBtn = document.getElementById('drive') as HTMLButtonElement;
  private dtCell = document.getElementById('pg-dt')!;
  private reportedCell = document.getElementById('pg-reported')!;
  private verdictCell = document.getElementById('pg-verdict')!;
  private verdictWrap = document.getElementById('pg-verdict-cell')!;

  private driveHandler?: DriveHandler;

  constructor(driveHandler?: DriveHandler) {
    this.driveHandler = driveHandler;
    const onInput = () => {
      this.speedOut.textContent = `${Number(this.speedInput.value).toFixed(1)} km/h`;
      this.distOut.textContent = `${Number(this.distInput.value).toFixed(2)} m`;
      this.clearReadout();
    };
    this.speedInput.addEventListener('input', onInput);
    this.distInput.addEventListener('input', onInput);
    this.driveBtn.addEventListener('click', () => this.runDrive());
    onInput();
  }

  private clearReadout(): void {
    this.dtCell.textContent = '—';
    this.reportedCell.textContent = '—';
    this.reportedCell.className = 'v';
    this.verdictCell.textContent = 'PRESS DRIVE';
    this.verdictWrap.className = 'cell wide';
  }

  private showResult(result: TimingResult): void {
    this.dtCell.innerHTML = `${result.measuredTimeS.toFixed(3)} <small>s</small>`;
    this.reportedCell.innerHTML = `${formatKmh(result.reportedSpeedKmh)} <small>km/h</small>`;
    const penalty = result.verdict === 'PENALTY';
    this.reportedCell.className = `v ${penalty ? 'red' : 'green'}`;
    this.verdictWrap.className = `cell wide ${penalty ? 'penalty' : 'ok'}`;
    this.verdictCell.textContent = penalty
      ? `PENALTY · +${result.overBy.toFixed(1)} KM/H · TRUE ${formatKmh(result.trueSpeedKmh)}`
      : `OK · TRUE ${formatKmh(result.trueSpeedKmh)} KM/H`;
  }

  private runDrive(): void {
    this.driveBtn.disabled = true;
    this.clearReadout();
    this.verdictCell.textContent = 'MEASURING…';

    const speed = Number(this.speedInput.value);
    const dist = Number(this.distInput.value);
    const finish = () => {
      this.driveBtn.disabled = false;
    };

    if (this.driveHandler) {
      this.driveHandler(speed, dist, (r) => this.showResult(r), finish);
    } else {
      // no 3D — still run the measurement in real time
      const result = computeTiming({
        trueSpeedKmh: speed,
        realDistanceM: MONACO.REAL_M,
        configuredDistanceM: dist,
        limitKmh: MONACO.LIMIT_KMH,
      });
      setTimeout(() => {
        this.showResult(result);
        finish();
      }, result.measuredTimeS * 1000);
    }
  }
}
