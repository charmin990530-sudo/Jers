import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';

type Theme = 'light' | 'dark';
const STORAGE_KEY = 'byjers-theme';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  private readonly view = this.document.defaultView;
  private readonly destroyRef = inject(DestroyRef);
  private readonly media = this.view?.matchMedia?.('(prefers-color-scheme: dark)');
  private preference = this.readPreference();
  readonly isDark = signal(false);

  constructor() {
    this.apply(this.preference ?? this.systemTheme());
    const onSystemChange = () => {
      if (!this.preference) this.apply(this.systemTheme());
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY && event.key !== null) return;
      this.preference = this.readPreference();
      this.apply(this.preference ?? this.systemTheme());
    };
    this.media?.addEventListener('change', onSystemChange);
    this.view?.addEventListener('storage', onStorage);
    this.destroyRef.onDestroy(() => {
      this.media?.removeEventListener('change', onSystemChange);
      this.view?.removeEventListener('storage', onStorage);
    });
  }

  toggle(): void {
    this.preference = this.isDark() ? 'light' : 'dark';
    try { this.view?.localStorage.setItem(STORAGE_KEY, this.preference); } catch { /* El cambio funciona también sin almacenamiento. */ }
    this.apply(this.preference);
  }

  private readPreference(): Theme | null {
    try {
      const stored = this.view?.localStorage.getItem(STORAGE_KEY);
      return stored === 'light' || stored === 'dark' ? stored : null;
    } catch { return null; }
  }

  private systemTheme(): Theme { return this.media?.matches ? 'dark' : 'light'; }

  private apply(theme: Theme): void {
    this.isDark.set(theme === 'dark');
    this.document.documentElement.dataset['theme'] = theme;
    this.document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'dark' ? '#17131b' : '#faf4ef');
  }
}
