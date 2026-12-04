// Aplicar la preferencia antes del primer dibujo evita un destello claro al volver.
(() => {
  let saved;
  try { saved = localStorage.getItem('byjers-theme'); } catch { /* Almacenamiento bloqueado. */ }
  const theme = saved === 'light' || saved === 'dark'
    ? saved
    : window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#17131b' : '#faf4ef');
})();
