import { afterNextRender, Component, computed, ElementRef, inject, NgZone, OnDestroy, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ScrollFrames } from './scroll-frames';
import { ThemeToggle } from '../../../shared/components/theme-toggle/theme-toggle';

const sheets = (format: string) => Array.from({ length: 16 }, (_, i) => `/frames/${format}-v2/sheet-${String(i + 1).padStart(2, '0')}.webp`);

export function followScroll(current: number, target: number, elapsed: number): number {
  if (Math.abs(target - current) < .001) return target;
  return current + (target - current) * (1 - Math.exp(-Math.min(64, Math.max(0, elapsed)) / 65));
}

@Component({
  selector: 'app-bienvenida',
  imports: [RouterLink, ThemeToggle],
  templateUrl: './bienvenida.html',
  styleUrl: './bienvenida.scss',
})
export class Bienvenida implements OnDestroy {
  private zone = inject(NgZone);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private frameCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('frameCanvas');
  private progressBar = viewChild<ElementRef<HTMLElement>>('progressBar');
  private frames?: ScrollFrames;
  private cleanup?: () => void;
  private disposed = false;
  readonly loading = signal(true);
  readonly loadProgress = signal(0);
  readonly reducedMotion = signal(false);
  readonly framesReady = signal(false);
  readonly chapter = signal(0);
  private progressValue = 0;
  readonly chapters = [
    { label: '01 / LA BIENVENIDA', title: 'Tu universo,', accent: 'a un paso.', description: 'Hay lugares que te hacen sentir tú. Bienvenida a By Jers.' },
    { label: '02 / CRUZA LA PUERTA', title: 'Entra.', accent: 'Inspírate.', description: 'Un espacio para descubrir el color, las texturas y tus próximos favoritos.' },
    { label: '03 / ESTÁS EN CASA', title: 'La belleza', accent: 'empieza en ti.', description: 'Maquillaje y cuidado capilar. Elige lo que va contigo.' },
  ];
  readonly current = computed(() => this.chapters[this.chapter()]);

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => this.init()));
  }

  goToChapter(index: number): void {
    const section = this.host.nativeElement.querySelector<HTMLElement>('.story-scroll');
    if (!section) return;
    const distance = section.offsetHeight - (section.querySelector<HTMLElement>('.story-stage')?.offsetHeight ?? innerHeight);
    window.scrollTo({ top: section.getBoundingClientRect().top + scrollY + distance * index / 2, behavior: this.reducedMotion() ? 'instant' : 'smooth' });
  }

  ngOnDestroy(): void { this.disposed = true; this.cleanup?.(); this.frames?.dispose(); }

  private init(): void {
    const section = this.host.nativeElement.querySelector<HTMLElement>('.story-scroll')!;
    const progressBar = this.progressBar()?.nativeElement;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    let frame = 0;
    let lastTime = 0;
    let format = '';
    let viewportWidth = innerWidth;
    let sectionTop = 0;
    let distance = 1;
    const measure = () => {
      sectionTop = section.getBoundingClientRect().top + scrollY;
      distance = Math.max(1, section.offsetHeight - section.querySelector<HTMLElement>('.story-stage')!.offsetHeight);
    };
    measure();
    const unlock = () => {
      if (!this.disposed) this.zone.run(() => { this.loadProgress.set(100); this.loading.set(false); });
    };
    const update = (now: number) => {
      frame = 0;
      const target = media.matches ? 1 : Math.min(1, Math.max(0, (scrollY - sectionTop) / distance));
      const p = media.matches ? 1 : followScroll(this.progressValue, target, lastTime ? now - lastTime : 16);
      lastTime = now;
      this.progressValue = p;
      if (progressBar) progressBar.style.transform = `scaleX(${p})`;
      this.frames?.seek(p);
      const next = Math.min(2, Math.floor(p * 3));
      if (next !== this.chapter()) this.zone.run(() => this.chapter.set(next));
      if (p !== target) schedule();
      else lastTime = 0;
    };
    const schedule = () => { if (!frame && !this.disposed) frame = requestAnimationFrame(update); };
    const configure = () => {
      const nextFormat = media.matches ? 'still' : innerHeight > innerWidth ? innerWidth <= 600 ? 'mobile' : 'tablet' : 'desktop';
      if (format === nextFormat) return;
      format = nextFormat;
      this.frames?.dispose(); this.frames = undefined;
      this.zone.run(() => { this.reducedMotion.set(media.matches); this.framesReady.set(false); });
      if (media.matches) { unlock(); schedule(); return; }
      const instance = new ScrollFrames(this.frameCanvas().nativeElement, ready => {
        if (!this.disposed && this.frames === instance) this.zone.run(() => this.framesReady.set(ready));
      });
      this.frames = instance;
      void instance.start(sheets(format)).then(() => {
        if (this.disposed || this.frames !== instance) return;
        unlock(); schedule();
      });
      instance.seek(this.progressValue);
    };
    const resize = () => {
      // La barra de Safari solo cambia la altura: nunca corregir el scroll ahí.
      const rotated = viewportWidth !== innerWidth;
      const insideStory = scrollY >= sectionTop && scrollY <= sectionTop + distance;
      viewportWidth = innerWidth;
      measure();
      if (rotated) {
        if (insideStory) window.scrollTo({ top: sectionTop + this.progressValue * distance, behavior: 'instant' });
        configure();
      }
      schedule();
    };
    const motionChange = () => { configure(); measure(); schedule(); };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', resize, { passive: true });
    media.addEventListener('change', motionChange);
    void document.fonts?.ready.then(() => { if (!this.disposed) { measure(); schedule(); } });
    this.cleanup = () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule); window.removeEventListener('resize', resize);
      media.removeEventListener('change', motionChange);
    };
    configure(); schedule();
  }
}
