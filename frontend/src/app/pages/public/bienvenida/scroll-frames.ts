/** Atlas de seis imágenes: menos peticiones y ningún seek de video durante el gesto. */
const COLUMNS = 3;
const PER_SHEET = 6;
const CONCURRENCY = 4;

export class ScrollFrames {
  private readonly context: CanvasRenderingContext2D | null;
  private readonly images: (HTMLImageElement | undefined)[] = [];
  private readonly loaded = new Set<number>();
  private sources: string[] = [];
  private target = 0;
  private shown = -1;
  private active = 0;
  private next = 0;
  private frame = 0;
  private disposed = false;
  private announced = false;
  private finish?: (ready: boolean) => void;
  private timer?: ReturnType<typeof setTimeout>;
  private readonly observer?: ResizeObserver;

  constructor(private readonly canvas: HTMLCanvasElement, private readonly onReady: (ready: boolean) => void) {
    this.context = canvas.getContext('2d', { alpha: false, desynchronized: true });
    if (typeof ResizeObserver !== 'undefined') {
      this.observer = new ResizeObserver(() => this.resize());
      this.observer.observe(canvas);
    }
  }

  start(sources: string[]): Promise<boolean> {
    if (this.disposed || !this.context || !sources.length) return Promise.resolve(false);
    this.sources = sources;
    this.resize();
    const result = new Promise<boolean>(resolve => { this.finish = resolve; });
    // Si la red falla, el póster y el enlace a la tienda siguen disponibles.
    this.timer = setTimeout(() => this.settle(false), 1600);
    this.pump();
    return result;
  }

  seek(progress: number): void {
    if (this.disposed || !this.sources.length) return;
    this.target = Math.round(Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0)) * (this.sources.length * PER_SHEET - 1));
    const sheet = Math.floor(this.target / PER_SHEET);
    if (!this.images[sheet]) this.load(sheet);
    this.draw();
  }

  dispose(): void {
    this.disposed = true;
    this.settle(false);
    cancelAnimationFrame(this.frame);
    this.observer?.disconnect();
    for (const image of this.images) {
      if (image) { image.onload = null; image.onerror = null; image.src = ''; }
    }
    this.images.length = 0;
    this.loaded.clear();
    // Libera también el buffer gráfico al salir de la bienvenida.
    this.canvas.width = this.canvas.height = 1;
  }

  private pump(): void {
    while (!this.disposed && this.next < this.sources.length && this.active < CONCURRENCY) {
      const index = this.next++;
      if (!this.images[index]) this.load(index);
    }
  }

  private load(index: number): void {
    if (this.disposed || this.images[index]) return;
    const image = new Image();
    this.images[index] = image;
    this.active++;
    image.decoding = 'async';
    const finish = (ok: boolean) => {
      if (this.disposed) return;
      this.active--;
      if (ok) {
        this.loaded.add(index);
        // Subir el atlas antes del siguiente gesto y restaurar el cuadro visible
        // en el mismo frame. No hay una animación adicional detrás del loader.
        this.paint(index * PER_SHEET);
        this.shown = -1;
        this.draw();
        if (!this.announced) { this.announced = true; this.onReady(true); }
        this.settle(true);
      }
      this.pump();
      if (!this.active && this.next >= this.sources.length && !this.loaded.size) this.settle(false);
    };
    image.onload = () => { void image.decode().then(() => finish(true), () => finish(false)); };
    image.onerror = () => finish(false);
    image.src = this.sources[index];
  }

  private draw(): void {
    if (this.disposed || !this.loaded.size) return;
    let closest = this.target;
    if (!this.loaded.has(Math.floor(closest / PER_SHEET))) {
      let distance = Infinity;
      for (const sheet of this.loaded) {
        const candidate = Math.max(sheet * PER_SHEET, Math.min(sheet * PER_SHEET + PER_SHEET - 1, this.target));
        if (Math.abs(candidate - this.target) < distance) { closest = candidate; distance = Math.abs(candidate - this.target); }
      }
    }
    if (closest !== this.shown) { this.paint(closest); this.shown = closest; }
  }

  private paint(index: number): void {
    const image = this.images[Math.floor(index / PER_SHEET)];
    if (!image || !this.context) return;
    const width = image.naturalWidth / COLUMNS;
    const height = image.naturalHeight / 2;
    const scale = Math.max(this.canvas.width / width, this.canvas.height / height);
    this.context.drawImage(image, (index % COLUMNS) * width, Math.floor(index % PER_SHEET / COLUMNS) * height, width, height,
      (this.canvas.width - width * scale) / 2, (this.canvas.height - height * scale) / 2, width * scale, height * scale);
  }

  private resize(): void {
    const bounds = this.canvas.getBoundingClientRect();
    const ratio = Math.min(1.2, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(bounds.width * ratio));
    const height = Math.max(1, Math.round(bounds.height * ratio));
    if (this.canvas.width === width && this.canvas.height === height) return;
    this.canvas.width = width; this.canvas.height = height; this.shown = -1;
    if (!this.frame) this.frame = requestAnimationFrame(() => { this.frame = 0; this.draw(); });
  }

  private settle(ready: boolean): void {
    clearTimeout(this.timer);
    this.finish?.(ready);
    this.finish = undefined;
  }
}
