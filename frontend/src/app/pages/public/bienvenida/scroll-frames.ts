/**
 * Recorrido por fotogramas ya decodificados en el navegador.
 * Evita la latencia de `video.currentTime` en Safari móvil: el scroll solo
 * elige una imagen y la dibuja en canvas, sin esperar al decodificador.
 */
// 1.2× conserva nitidez sobre el video fuente (540 px) sin que Safari tenga
// que componer ~600 000 píxeles por fotograma, que es donde se atascaba.
const MAX_DPR = 1.2;
const CONCURRENCY = 6;

export class ScrollFrames {
  private readonly context: CanvasRenderingContext2D | null;
  private readonly images: (HTMLImageElement | undefined)[] = [];
  private readonly ready: boolean[] = [];
  private readonly requested: boolean[] = [];
  private readonly decoded: boolean[] = [];
  private readonly decodedReady: boolean[] = [];
  private sources: string[] = [];
  private target = 0;
  private shown = -1;
  private cssWidth = 0;
  private next = 0;
  private active = 0;
  private completed = 0;
  private frame = 0;
  private prewarmFrame = 0;
  private prewarmIndex = 0;
  private prewarming = false;
  private pendingTarget: number | null = null;
  private disposed = false;
  private finished = false;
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
    if (this.disposed) return Promise.resolve(false);
    this.sources = sources;
    this.resize();
    const result = new Promise<boolean>(resolve => { this.finish = resolve; });
    this.timer = setTimeout(() => this.settle(false), 8000);
    this.pump();
    return result;
  }

  seek(progress: number): void {
    const last = this.sources.length - 1;
    if (last < 0) return;
    this.target = Math.max(0, Math.min(last, Math.round(progress * last)));
    // Durante el precalentamiento el loader sigue visible: solo se guarda la
    // posición para restaurarla al terminar, sin romper la secuencia de dibujo.
    if (this.prewarming) { this.pendingTarget = this.target; return; }
    // El fotograma que se está mirando tiene prioridad sobre la carga en orden.
    if (!this.requested[this.target]) this.load(this.target);
    else if (this.ready[this.target] && !this.decoded[this.target]) this.decode(this.target);
    // `seek` ya se llama dentro del rAF del scroll: dibujar aquí evita otro
    // fotograma de espera y deja el canvas sincronizado con la posición.
    this.draw();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.settle(false);
    cancelAnimationFrame(this.frame);
    cancelAnimationFrame(this.prewarmFrame);
    this.observer?.disconnect();
    for (const image of this.images) {
      if (!image) continue;
      image.onload = null;
      image.onerror = null;
    }
    this.images.length = 0;
    this.ready.length = 0;
    this.requested.length = 0;
    this.decoded.length = 0;
    this.decodedReady.length = 0;
    this.context?.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }

  private pump(): void {
    while (this.next < this.sources.length && this.active < CONCURRENCY) {
      const index = this.next++;
      if (!this.requested[index]) this.load(index);
    }
  }

  private load(index: number): void {
    if (this.disposed || this.requested[index]) return;
    this.requested[index] = true;
    const image = new Image();
    this.images[index] = image;
    image.decoding = 'async';
    image.onload = () => {
      this.active--;
      if (this.disposed) return;
      this.ready[index] = true;
      if (index === 0) this.resize();
      this.decode(index);
      if (index === this.target) this.schedule();
      this.pump();
    };
    image.onerror = () => {
      this.active--;
      if (this.disposed) return;
      this.completed++;
      if (index === 0) this.settle(false);
      if (this.completed >= this.sources.length) this.beginPrewarm();
      this.pump();
    };
    this.active++;
    image.src = this.sources[index];
  }

  private schedule(): void {
    if (!this.frame && !this.disposed) this.frame = requestAnimationFrame(() => this.draw());
  }

  private draw(): void {
    if (this.frame) cancelAnimationFrame(this.frame);
    this.frame = 0;
    if (!this.context || !this.images.length) return;
    // Preferir un fotograma ya decodificado evita bloquear el hilo principal.
    const index = this.decodedReady[this.target] ? this.target : this.nearestDecoded();
    const fallback = index >= 0 ? index : this.ready[this.target] ? this.target : this.nearestReady();
    if (fallback < 0 || fallback === this.shown) return;
    const image = this.images[fallback];
    if (!image) return;
    const width = this.canvas.width;
    const height = this.canvas.height;
    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
    const drawWidth = image.naturalWidth * scale;
    const drawHeight = image.naturalHeight * scale;
    this.context.drawImage(image, (width - drawWidth) / 2, (height - drawHeight) / 2, drawWidth, drawHeight);
    this.shown = fallback;
  }

  private nearestReady(): number {
    let best = -1;
    let distance = Infinity;
    for (let index = 0; index < this.ready.length; index++) {
      if (!this.ready[index]) continue;
      const current = Math.abs(index - this.target);
      if (current < distance) { best = index; distance = current; }
    }
    return best;
  }

  private nearestDecoded(): number {
    let best = -1;
    let distance = Infinity;
    for (let index = 0; index < this.decodedReady.length; index++) {
      if (!this.decodedReady[index]) continue;
      const current = Math.abs(index - this.target);
      if (current < distance) { best = index; distance = current; }
    }
    return best;
  }

  private decode(index: number): void {
    if (this.decoded[index]) return;
    this.decoded[index] = true;
    const image = this.images[index];
    const done = () => {
      if (this.disposed) return;
      this.decodedReady[index] = true;
      this.completed++;
      if (this.completed >= this.sources.length) this.beginPrewarm();
      if (index === this.target) this.schedule();
    };
    if (image && typeof image.decode === 'function') void image.decode().then(done).catch(done);
    else done();
  }

  private announce(): void {
    if (this.announced) return;
    this.announced = true;
    this.onReady(true);
  }

  /**
   * Dibuja cada fotograma una vez tras el loader. La primera vez que Safari
   * pinta una imagen la sube a la GPU; hacerlo aquí evita que ese coste caiga
   * en la primera pasada del usuario y se note como una pausa.
   */
  private beginPrewarm(): void {
    if (this.prewarming || this.finished || this.disposed) return;
    this.prewarming = true;
    this.prewarmIndex = 0;
    this.prewarmFrame = requestAnimationFrame(() => this.prewarmStep());
  }

  private prewarmStep(): void {
    this.prewarmFrame = 0;
    if (this.disposed || this.finished) { this.prewarming = false; return; }
    if (this.prewarmIndex >= this.sources.length) {
      this.prewarming = false;
      this.target = this.pendingTarget ?? 0;
      this.pendingTarget = null;
      this.shown = -1;
      this.draw();
      this.settle(true);
      return;
    }
    this.target = this.prewarmIndex++;
    this.shown = -1;
    this.draw();
    this.prewarmFrame = requestAnimationFrame(() => this.prewarmStep());
  }

  private resize(): void {
    const bounds = this.canvas.getBoundingClientRect();
    // La barra del navegador cambia la altura al empezar a desplazar. Redimensionar
    // el canvas en cada cambio borraba el fotograma y provocaba el tirón.
    if (this.cssWidth > 0 && Math.abs(bounds.width - this.cssWidth) <= 1) return;
    this.cssWidth = bounds.width;
    const ratio = Math.min(MAX_DPR, window.devicePixelRatio || 1);
    const width = Math.max(1, Math.round(bounds.width * ratio));
    const height = Math.max(1, Math.round(bounds.height * ratio));
    if (this.canvas.width === width && this.canvas.height === height) return;
    this.canvas.width = width;
    this.canvas.height = height;
    this.shown = -1;
    this.schedule();
  }

  private settle(ready: boolean): void {
    if (this.finished) return;
    this.finished = true;
    this.prewarming = false;
    cancelAnimationFrame(this.prewarmFrame);
    clearTimeout(this.timer);
    if (ready) this.announce();
    else if (!this.announced) this.onReady(false);
    this.finish?.(ready);
    this.finish = undefined;
  }
}
