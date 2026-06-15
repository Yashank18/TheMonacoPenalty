import * as THREE from 'three';

interface LabelItem {
  el: HTMLElement;
  anchor: THREE.Vector3;
  appearAt: number;
}

/**
 * DOM labels projected from 3D anchors — crisper than sprite text
 * and free font rendering. Visibility gated by a 0..1 reveal value.
 */
export class LabelLayer {
  private container = document.getElementById('labels')!;
  private items: LabelItem[] = [];
  private progress = 0;
  private tmp = new THREE.Vector3();

  add(text: string, className: string, anchor: THREE.Vector3, appearAt: number): HTMLElement {
    const el = document.createElement('div');
    el.className = `lbl ${className}`;
    el.textContent = text;
    this.container.appendChild(el);
    this.items.push({ el, anchor, appearAt });
    return el;
  }

  /** Move an existing label's 3D anchor (e.g. follow the moving switch). */
  setAnchor(el: HTMLElement, anchor: THREE.Vector3): void {
    const item = this.items.find((i) => i.el === el);
    if (item) item.anchor.copy(anchor);
  }

  setProgress(p: number): void {
    this.progress = p;
  }

  update(camera: THREE.PerspectiveCamera): void {
    const w = window.innerWidth;
    const h = window.innerHeight;
    for (const item of this.items) {
      this.tmp.copy(item.anchor).project(camera);
      const behind = this.tmp.z > 1;
      const show = !behind && this.progress >= item.appearAt;
      item.el.classList.toggle('show', show);
      if (show) {
        const x = (this.tmp.x * 0.5 + 0.5) * w;
        const y = (-this.tmp.y * 0.5 + 0.5) * h;
        item.el.style.left = `${x.toFixed(1)}px`;
        item.el.style.top = `${y.toFixed(1)}px`;
      }
    }
  }
}
