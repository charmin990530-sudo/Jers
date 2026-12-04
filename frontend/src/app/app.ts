import { afterNextRender, Component, DestroyRef, inject, NgZone, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { ApiService } from './core/services/api.service';
import { syncViewportSize } from './shared/utils/viewport-size';
import { ThemeToggle } from './shared/components/theme-toggle/theme-toggle';

@Component({
  selector: 'app-root',
  host: { class: 'liquid-ui' },
  imports: [RouterOutlet, RouterLink, RouterLinkActive, ThemeToggle],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  readonly api = inject(ApiService);
  private router = inject(Router);
  private destroyRef = inject(DestroyRef);
  private zone = inject(NgZone);
  private sessionRequested = false;

  readonly menuAbierto = signal(false);
  readonly cookieNotice = signal(typeof localStorage !== 'undefined' && localStorage.getItem('byjers-cookies') === 'accepted' ? false : true);
  readonly menuCuenta = signal(false);
  readonly errorSesion = signal<string | null>(null);
  readonly cerrandoSesion = signal(false);
  readonly enBienvenida = signal(this.esBienvenida(this.router.url));
  readonly anio = new Date().getFullYear();
  readonly whatsappUrl = 'https://wa.me/573114333561';
  readonly correoContacto = 'charmin990530@gmail.com';
  readonly correoUrl = 'mailto:charmin990530@gmail.com';

  constructor() {
    afterNextRender(() => this.zone.runOutsideAngular(() => {
      const stop = syncViewportSize(document.documentElement, window);
      this.destroyRef.onDestroy(stop);
    }));
    this.requestSession();
    this.router.events.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((evento) => {
      if (evento instanceof NavigationEnd) {
        this.enBienvenida.set(this.esBienvenida(evento.urlAfterRedirects));
        this.setMenu(false);
        this.menuCuenta.set(false);
        this.requestSession();
      }
    });
  }

  private requestSession(): void {
    if (this.enBienvenida() || this.sessionRequested) return;
    this.sessionRequested = true;
    void this.api.getMe();
  }

  private esBienvenida(url: string): boolean {
    return ['/', '/bienvenida', '/bienvenida.html', '/index.html'].includes(url.split(/[?#]/)[0]);
  }

  alternarMenu(): void {
    this.setMenu(!this.menuAbierto());
  }

  private setMenu(abierto: boolean): void {
    this.menuAbierto.set(abierto);
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('menu-open', abierto);
      document.body.style.overflow = abierto ? 'hidden' : '';
    }
  }

  alternarCuenta(): void {
    this.menuCuenta.update((abierto) => !abierto);
  }

  aceptarCookies(): void {
    try { localStorage.setItem('byjers-cookies', 'accepted'); } catch { /* sin almacenamiento, el aviso reaparece */ }
    this.cookieNotice.set(false);
  }

  cerrarMenu(): void {
    this.setMenu(false);
    this.menuCuenta.set(false);
  }

  async cerrarSesion(): Promise<void> {
    if (this.cerrandoSesion()) return;
    this.cerrandoSesion.set(true);
    this.errorSesion.set(null);
    const respuesta = await this.api.logout();
    this.cerrandoSesion.set(false);
    if (!respuesta.ok) {
      this.errorSesion.set('No se pudo cerrar la sesión. Revisa tu conexión e inténtalo de nuevo.');
      return;
    }
    this.cerrarMenu();
    await this.router.navigateByUrl('/tienda');
  }
}
