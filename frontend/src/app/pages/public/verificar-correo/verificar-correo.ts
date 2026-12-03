import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../../core/services/api.service';

@Component({
  selector: 'app-verificar-correo',
  imports: [RouterLink],
  template: `
    <section class="verificar">
      @if (estado() === 'cargando') {
        <h1>Verificando tu correo…</h1>
        <p>Espera un momento, estamos confirmando tu cuenta.</p>
      } @else if (estado() === 'ok') {
        <h1>¡Correo verificado!</h1>
        <p>Ya confirmaste tu dirección de correo.</p>
      } @else {
        <h1>No se pudo verificar</h1>
        <p>{{ mensaje() || 'El enlace no es válido o ha vencido. Solicita otro desde la pantalla de inicio de sesión.' }}</p>
      }

      <div class="acciones">
        <a routerLink="/tienda" class="btn">Volver a la página</a>
        @if (estado() === 'ok') {
          <a routerLink="/login" class="btn btn-primario">Iniciar sesión</a>
        } @else if (estado() === 'error') {
          <a routerLink="/login" class="btn btn-primario">Solicitar otro enlace</a>
        }
      </div>
    </section>
  `,
  styles: [`
    .verificar { max-width: 560px; margin: 3rem auto; padding: 2rem; text-align: center; }
    .verificar h1 { margin-bottom: .5rem; }
    .acciones { margin-top: 1.5rem; display: flex; gap: .75rem; justify-content: center; flex-wrap: wrap; }
    .btn { display: inline-block; padding: .8rem 1.2rem; border-radius: 8px; border: 1px solid var(--line, #ccc); text-decoration: none; font-weight: 700; color: var(--text, #222); }
    .btn-primario { background: var(--accent, #7a2e3a); color: var(--accent-contrast, #fff); border-color: transparent; }
  `],
})
export class VerificarCorreo implements OnInit {
  private route = inject(ActivatedRoute);
  private api = inject(ApiService);

  readonly estado = signal<'cargando' | 'ok' | 'error'>('cargando');
  readonly mensaje = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    const token = this.route.snapshot.queryParamMap.get('token') || '';
    if (!token) { this.estado.set('error'); return; }
    try {
      const resp = await this.api.request(`/auth/verify-email?token=${encodeURIComponent(token)}`, { method: 'GET', requiereCsrf: false });
      if (resp.ok) { this.estado.set('ok'); }
      else { this.estado.set('error'); this.mensaje.set(resp.msg || null); }
    } catch {
      this.estado.set('error');
    }
  }
}
