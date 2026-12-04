import { TestBed } from '@angular/core/testing';
import { ThemeService } from './theme.service';

describe('Preferencia de apariencia', () => {
  let saved: string | null;
  let systemDark: boolean;
  let media: MediaQueryList;
  let oldTheme: string | undefined;
  let oldBarColor: string | null | undefined;

  beforeEach(() => {
    saved = null; systemDark = false;
    oldTheme = document.documentElement.dataset['theme'];
    oldBarColor = document.querySelector('meta[name="theme-color"]')?.getAttribute('content');
    media = Object.assign(new EventTarget(), { media: '(prefers-color-scheme: dark)' }) as MediaQueryList;
    Object.defineProperty(media, 'matches', { get: () => systemDark });
    spyOn(window, 'matchMedia').and.returnValue(media);
    spyOn(Storage.prototype, 'getItem').and.callFake(key => key === 'byjers-theme' ? saved : null);
    spyOn(Storage.prototype, 'setItem').and.callFake((key, value) => { if (key === 'byjers-theme') saved = value; });
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    if (oldTheme === undefined) delete document.documentElement.dataset['theme'];
    else document.documentElement.dataset['theme'] = oldTheme;
    if (oldBarColor) document.querySelector('meta[name="theme-color"]')?.setAttribute('content', oldBarColor);
  });

  it('sigue al sistema mientras no haya una elección guardada', () => {
    systemDark = true;
    const theme = TestBed.inject(ThemeService);
    expect(theme.isDark()).toBeTrue();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    systemDark = false; media.dispatchEvent(new Event('change'));
    expect(theme.isDark()).toBeFalse();
    expect(saved).toBeNull();
  });

  it('respeta la elección guardada aunque el sistema cambie', () => {
    saved = 'light'; systemDark = true;
    const theme = TestBed.inject(ThemeService);
    media.dispatchEvent(new Event('change'));
    expect(theme.isDark()).toBeFalse();
    expect(document.documentElement.dataset['theme']).toBe('light');
  });

  it('alterna y recuerda el modo en una nueva instancia', () => {
    const theme = TestBed.inject(ThemeService);
    theme.toggle();
    expect(saved).toBe('dark');
    TestBed.resetTestingModule();
    const restored = TestBed.inject(ThemeService);
    expect(restored.isDark()).toBeTrue();
    restored.toggle();
    expect(saved).toBe('light');
    expect(document.documentElement.dataset['theme']).toBe('light');
  });

  it('permite cambiar de modo aunque el almacenamiento esté bloqueado', () => {
    (Storage.prototype.getItem as jasmine.Spy).and.throwError('SecurityError');
    (Storage.prototype.setItem as jasmine.Spy).and.throwError('SecurityError');
    const theme = TestBed.inject(ThemeService);
    expect(() => theme.toggle()).not.toThrow();
    expect(theme.isDark()).toBeTrue();
    expect(document.documentElement.dataset['theme']).toBe('dark');
    media.dispatchEvent(new Event('change'));
    expect(theme.isDark()).toBeTrue();
  });

  it('sincroniza otra pestaña y vuelve al sistema si se borra la preferencia', () => {
    const theme = TestBed.inject(ThemeService);
    saved = 'dark'; window.dispatchEvent(new StorageEvent('storage', { key: 'byjers-theme' }));
    expect(theme.isDark()).toBeTrue();
    saved = null; window.dispatchEvent(new StorageEvent('storage', { key: null }));
    expect(theme.isDark()).toBeFalse();
  });

  it('ignora valores inválidos y deja de escuchar al destruirse', () => {
    saved = 'invalid'; systemDark = true;
    const remove = spyOn(media, 'removeEventListener').and.callThrough();
    const theme = TestBed.inject(ThemeService);
    expect(theme.isDark()).toBeTrue();
    TestBed.resetTestingModule();
    systemDark = false; media.dispatchEvent(new Event('change'));
    expect(theme.isDark()).toBeTrue();
    expect(remove).toHaveBeenCalled();
  });
});
