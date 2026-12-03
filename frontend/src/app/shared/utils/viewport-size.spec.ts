import { syncViewportSize } from './viewport-size';

describe('Tamaño visible de la página', () => {
  let root: HTMLElement;
  let view: Window;
  let viewport: VisualViewport;
  let pending: FrameRequestCallback | undefined;
  let stop: () => void;
  const resize = (width: number, height: number, scale = 1) => {
    Object.assign(viewport, { width, height, scale });
    viewport.dispatchEvent(new Event('resize'));
    const callback = pending;
    pending = undefined;
    callback?.(0);
  };

  beforeEach(() => {
    root = document.createElement('div');
    // El ancho antiguo del documento no debe limitar el área visible horizontal.
    Object.defineProperty(root, 'clientWidth', { value: 768 });
    viewport = Object.assign(new EventTarget(), { width: 768, height: 1024, scale: 1 }) as VisualViewport;
    view = Object.assign(new EventTarget(), {
      visualViewport: viewport, innerWidth: 768, innerHeight: 1024,
      requestAnimationFrame: (callback: FrameRequestCallback) => { pending = callback; return 1; },
      cancelAnimationFrame: () => { pending = undefined; },
    }) as unknown as Window;
    stop = syncViewportSize(root, view);
  });
  afterEach(() => stop());

  it('actualiza ancho y alto al girar aunque el documento conserve el ancho vertical', () => {
    resize(1024, 648);
    expect(root.style.getPropertyValue('--viewport-width')).toBe('1024px');
    expect(root.style.getPropertyValue('--viewport-height')).toBe('648px');
    resize(768, 900);
    expect(root.style.getPropertyValue('--viewport-width')).toBe('768px');
  });

  it('permite ampliar con los dedos sin encoger el contenido', () => {
    resize(512, 324, 2);
    expect(root.style.getPropertyValue('--viewport-width')).toBe('1024px');
    expect(root.style.getPropertyValue('--viewport-height')).toBe('648px');
  });

  it('descuenta la barra de desplazamiento sin introducir desbordamiento horizontal', () => {
    Object.assign(view, { innerWidth: 1366 });
    resize(1351, 1024);
    expect(root.style.getPropertyValue('--viewport-width')).toBe('1351px');
  });

  it('libera los eventos y las dimensiones al destruir la aplicación', () => {
    stop();
    resize(1024, 648);
    expect(root.style.getPropertyValue('--viewport-width')).toBe('');
    expect(pending).toBeUndefined();
  });
});
