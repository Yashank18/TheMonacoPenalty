export interface ScrollState {
  /** active chapter index (data-chapter value) */
  index: number;
  /** 0..1 progress through the active chapter */
  progress: number;
  /** 0..1 progress through the whole document */
  overall: number;
}

interface Section {
  el: HTMLElement;
  index: number;
  top: number;
  height: number;
}

/**
 * Measures [data-chapter] sections once (and on resize), then converts
 * scrollY into {chapter, progress} — read once per rAF, no work in
 * scroll event handlers.
 */
export class ScrollManager {
  private sections: Section[] = [];
  private docHeight = 1;

  constructor() {
    this.measure();
    let timer: ReturnType<typeof setTimeout>;
    const remeasure = () => {
      clearTimeout(timer);
      timer = setTimeout(() => this.measure(), 150);
    };
    window.addEventListener('resize', remeasure);
    window.visualViewport?.addEventListener('resize', remeasure);
  }

  measure(): void {
    this.sections = [...document.querySelectorAll<HTMLElement>('[data-chapter]')].map((el) => {
      const rect = el.getBoundingClientRect();
      return {
        el,
        index: Number(el.dataset.chapter),
        top: rect.top + window.scrollY,
        height: rect.height,
      };
    });
    this.docHeight = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  }

  read(): ScrollState {
    const y = window.scrollY;
    const vh = window.innerHeight;

    let active = this.sections[0];
    for (const section of this.sections) {
      if (y >= section.top - vh * 0.4) active = section;
    }
    if (!active) return { index: 0, progress: 0, overall: 0 };

    const span = Math.max(1, active.height - vh);
    const progress = Math.min(1, Math.max(0, (y - active.top) / span));
    return {
      index: active.index,
      progress,
      overall: Math.min(1, y / this.docHeight),
    };
  }
}
