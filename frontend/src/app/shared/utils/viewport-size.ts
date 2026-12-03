/** Mantiene el ancho del documento alineado con el área visible al girar una tablet. */
export function syncViewportSize(root: HTMLElement, view: Window): () => void {
  const viewport = view.visualViewport;
  let frame = 0;
  const update = () => {
    frame = 0;
    // Compensar el pinch zoom conserva el tamaño del contenido y su accesibilidad.
    // No usar clientWidth: puede conservar el ancho anterior en WebKit al rotar.
    const scale = viewport?.scale || 1;
    const width = viewport?.width ? viewport.width * scale : view.innerWidth;
    const height = viewport?.height ? viewport.height * scale : view.innerHeight;
    for (const [name, size] of [['width', width], ['height', height]] as const) {
      if (Number.isFinite(size) && size > 0) {
        const value = `${Math.round(size * 100) / 100}px`;
        if (root.style.getPropertyValue(`--viewport-${name}`) !== value) {
          root.style.setProperty(`--viewport-${name}`, value);
        }
      }
    }
  };
  const schedule = () => { if (!frame) frame = view.requestAnimationFrame(update); };
  view.addEventListener('resize', schedule);
  view.addEventListener('orientationchange', schedule);
  view.addEventListener('pageshow', schedule);
  viewport?.addEventListener('resize', schedule);
  update();
  return () => {
    view.cancelAnimationFrame(frame);
    view.removeEventListener('resize', schedule);
    view.removeEventListener('orientationchange', schedule);
    view.removeEventListener('pageshow', schedule);
    viewport?.removeEventListener('resize', schedule);
    root.style.removeProperty('--viewport-width');
    root.style.removeProperty('--viewport-height');
  };
}
