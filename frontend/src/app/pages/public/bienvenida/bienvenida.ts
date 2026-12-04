import { afterNextRender, Component, computed, ElementRef, inject, NgZone, OnDestroy, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ScrollFrames } from './scroll-frames';
import { ScrollVideo } from './scroll-video';
import { ThemeToggle } from '../../../shared/components/theme-toggle/theme-toggle';

const MOBILE_FRAMES = Array.from({ length: 60 }, (_, index) => `/frames/mobile/f${String(index + 1).padStart(3, '0')}.webp`);

@Component({
  selector: 'app-bienvenida',
  imports: [RouterLink, ThemeToggle],
  templateUrl: './bienvenida.html',
  styleUrl: './bienvenida.scss',
})
export class Bienvenida implements OnDestroy {
  private zone = inject(NgZone);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private film = viewChild.required<ElementRef<HTMLVideoElement>>('film');
  private frameCanvas = viewChild.required<ElementRef<HTMLCanvasElement>>('frameCanvas');
  private progressBar = viewChild<ElementRef<HTMLElement>>('progressBar');
  private video?: ScrollVideo;
  private frames?: ScrollFrames;
  private cleanup?: () => void;
  private disposed = false;
  readonly loading = signal(true);
  readonly loadProgress = signal(0);
  readonly reducedMotion = signal(false);
  readonly videoReady = signal(false);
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
    const distance = section.offsetHeight - innerHeight;
    window.scrollTo({ top: section.getBoundingClientRect().top + scrollY + distance * index / 2, behavior: this.reducedMotion() ? 'instant' : 'smooth' });
  }

  ngOnDestroy(): void { this.disposed = true; this.cleanup?.(); this.video?.dispose(); this.frames?.dispose(); }

  private init(): void {
    const section = this.host.nativeElement.querySelector<HTMLElement>('.story-scroll')!;
    const progressBar = this.progressBar()?.nativeElement;
    const media = matchMedia('(prefers-reduced-motion: reduce)');
    const started = performance.now();
    let frame = 0;
    let reveal: ReturnType<typeof setTimeout> | undefined;
    let activeSource: string | undefined;
    // Solo un cambio real de ancho es un giro. La barra del navegador móvil
    // cambia la altura al empezar a desplazar: corregir ahí cortaba el gesto.
    let viewportWidth = innerWidth;
    // La altura del escenario se queda en `100svh`: la barra de Safari puede
    // ocultarse a mitad del gesto, pero el recorrido no debe cambiar de tamaño.
    let sectionTop = 0;
    let distance = 1;
    const measure = () => {
      const stage = section.querySelector<HTMLElement>('.story-stage');
      sectionTop = section.getBoundingClientRect().top + scrollY;
      distance = Math.max(1, section.offsetHeight - (stage?.offsetHeight ?? innerHeight));
    };
    measure();
    const unlock = () => {
      if (!this.disposed) this.zone.run(() => { this.loadProgress.set(100); this.loading.set(false); });
    };
    // Nunca se bloquea el scroll del documento ni el acceso directo al catálogo.
    const watchdog = setTimeout(unlock, 4500);
    const update = () => {
      frame = 0;
      const width = innerWidth;
      if (width !== viewportWidth) {
        // Girar el dispositivo: conservar una sola vez el avance logrado.
        viewportWidth = width;
        measure();
        window.scrollTo({ top: sectionTop + this.progressValue * distance, behavior: 'instant' });
        configure();
        schedule(); return;
      }
      const p = media.matches ? 1 : Math.min(1, Math.max(0, (scrollY - sectionTop) / distance));
      this.progressValue = p;
      if (progressBar) progressBar.style.transform = `scaleX(${p})`;
      this.frames?.seek(p);
      this.video?.seek(p);
      const next = Math.min(2, Math.floor(p * 3));
      if (next !== this.chapter()) this.zone.run(() => this.chapter.set(next));
    };
    const schedule = () => { if (!frame && !this.disposed) frame = requestAnimationFrame(update); };
    const configure = () => {
      // En teléfonos el video se pausa al buscar fotogramas: usar imágenes
      // ya decodificadas elimina esa espera y deja el scroll continuo.
      const framesMode = !media.matches && innerHeight > innerWidth && innerWidth <= 600;
      if (framesMode) {
        if (this.frames) { schedule(); return; }
        activeSource = '';
        this.video?.dispose();
        this.video = undefined;
        this.zone.run(() => { this.reducedMotion.set(false); this.videoReady.set(false); this.framesReady.set(false); });
        const instance = new ScrollFrames(this.frameCanvas().nativeElement, ready => {
          if (!this.disposed && this.frames === instance) this.zone.run(() => this.framesReady.set(ready));
        });
        this.frames = instance;
        this.zone.run(() => this.loadProgress.set(35));
        instance.seek(this.progressValue);
        void instance.start(MOBILE_FRAMES).then(() => {
          if (this.disposed || this.frames !== instance) return;
          this.zone.run(() => this.loadProgress.set(95));
          reveal = setTimeout(() => { clearTimeout(watchdog); unlock(); schedule(); }, Math.max(0, 800 - (performance.now() - started)));
        });
        schedule();
        return;
      }
      this.frames?.dispose();
      this.frames = undefined;
      this.zone.run(() => this.framesReady.set(false));
      const source = media.matches ? '' : innerHeight > innerWidth ? '/video/jers-store-entry-tablet-v1.mp4' : '/video/jers-store-entry-v1.mp4';
      if (!media.matches && source === activeSource && this.video) { schedule(); return; }
      activeSource = source;
      this.video?.dispose();
      this.video = undefined;
      this.zone.run(() => { this.reducedMotion.set(media.matches); this.videoReady.set(false); });
      if (media.matches) { clearTimeout(watchdog); unlock(); schedule(); return; }
      const instance = new ScrollVideo(this.film().nativeElement, ready => {
        if (!this.disposed && this.video === instance) this.zone.run(() => this.videoReady.set(ready));
      });
      this.video = instance;
      this.zone.run(() => this.loadProgress.set(35));
      instance.seek(this.progressValue);
      void instance.start(source).then(() => {
        if (this.disposed || this.video !== instance) return;
        this.zone.run(() => this.loadProgress.set(95));
        reveal = setTimeout(() => { clearTimeout(watchdog); unlock(); schedule(); }, Math.max(0, 800 - (performance.now() - started)));
      });
      schedule();
    };
    const resize = () => {
      measure(); configure(); schedule();
    };
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', resize, { passive: true });
    media.addEventListener('change', configure);
    void document.fonts?.ready.then(() => { if (!this.disposed) { measure(); schedule(); } });
    this.cleanup = () => {
      clearTimeout(watchdog); clearTimeout(reveal); cancelAnimationFrame(frame);
      window.removeEventListener('scroll', schedule); window.removeEventListener('resize', resize);
      media.removeEventListener('change', configure);
    };
    configure();
  }
}
