import { ScrollFrames } from './scroll-frames';
import { followScroll } from './bienvenida';

describe('Bienvenida sin búsquedas de video', () => {
  let images: HTMLImageElement[];
  let canvas: HTMLCanvasElement;
  let controller: ScrollFrames;
  let draw: jasmine.Spy;
  let ready: jasmine.Spy;
  const loaded = async (index: number) => {
    images[index].dispatchEvent(new Event('load'));
    await Promise.resolve();
  };
  beforeEach(() => {
    images = [];
    spyOn(window, 'Image').and.callFake(function () {
      const image = document.createElement('img');
      Object.defineProperties(image, { naturalWidth: { value: 1080 }, naturalHeight: { value: 1280 } });
      spyOn(image, 'decode').and.resolveTo();
      images.push(image);
      return image;
    });
    canvas = document.createElement('canvas');
    draw = jasmine.createSpy('drawImage'); ready = jasmine.createSpy('ready');
    spyOn(canvas, 'getContext').and.returnValue({ drawImage: draw } as unknown as CanvasRenderingContext2D);
    controller = new ScrollFrames(canvas, ready);
  });
  afterEach(() => controller.dispose());

  it('abre la bienvenida con el primer atlas sin esperar a descargarlos todos', async () => {
    const started = controller.start(Array.from({ length: 16 }, (_, i) => `/test-${i}.webp`));
    expect(images.length).toBe(4);
    await loaded(0);
    expect(await started).toBeTrue();
    expect(ready).toHaveBeenCalledOnceWith(true);
    expect(images.length).toBe(5);
  });

  it('recorta el cuadro correcto al avanzar y retroceder', async () => {
    const started = controller.start(['/a.webp', '/b.webp']);
    await loaded(0); await loaded(1); await started;
    controller.seek(1);
    expect(draw.calls.mostRecent().args.slice(0, 5)).toEqual([images[1], 720, 640, 360, 640]);
    controller.seek(0);
    expect(draw.calls.mostRecent().args.slice(0, 5)).toEqual([images[0], 0, 0, 360, 640]);
  });

  it('no bloquea la ruta cuando falla la red', async () => {
    const started = controller.start(['/ausente.webp']);
    images[0].dispatchEvent(new Event('error'));
    expect(await started).toBeFalse(); expect(ready).not.toHaveBeenCalled();
  });

  it('cancela callbacks y libera el canvas al salir de la ruta', async () => {
    const started = controller.start(['/a.webp']); controller.dispose();
    await loaded(0);
    expect(await started).toBeFalse(); expect(ready).not.toHaveBeenCalled();
    expect(canvas.width).toBe(1);
  });

  it('suaviza la rueda sin sobrepasar el destino ni mantener un bucle al acabar', () => {
    let progress = 0;
    for (let i = 0; i < 40; i++) progress = followScroll(progress, 1, 16);
    expect(progress).toBe(1);
    expect(followScroll(1, 0, 16)).toBeGreaterThan(0);
    expect(followScroll(1, 0, 16)).toBeLessThan(1);
    expect(followScroll(.5, .5, 16)).toBe(.5);
  });
});
