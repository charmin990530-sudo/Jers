import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../../core/services/api.service';
import { formatearFecha, mensajeError } from '../../../shared/utils/format';

interface UsuarioAdmin {
  _id: string;
  nombre: string;
  apellido?: string;
  email?: string;
  telefono?: string;
  role: 'user' | 'admin';
  activo: boolean;
  emailVerificado?: boolean;
  createdAt: string;
}

@Component({
  selector: 'app-admin-usuarios',
  imports: [FormsModule],
  templateUrl: './usuarios.html',
  styleUrl: './usuarios.scss',
})
export class AdminUsuarios {
  private api = inject(ApiService);
  readonly guardando = signal(false);
  readonly aviso = signal<string | null>(null);
  readonly pendiente = signal<{ usuario: UsuarioAdmin; accion: 'admin' | 'user' | 'eliminar' | 'activar' } | null>(null);
  filtroRol = '';
  filtroActivo = 'true';

  esPropia(usuario: UsuarioAdmin): boolean {
    const actual = this.api.usuario();
    return usuario._id === (actual?._id ?? actual?.id);
  }

  preparar(usuario: UsuarioAdmin, accion: 'admin' | 'user' | 'eliminar' | 'activar'): void {
    if (this.guardando() || this.esPropia(usuario)) return;
    this.pendiente.set({ usuario, accion }); this.aviso.set(null); this.error.set(null);
  }

  async confirmar(): Promise<void> {
    const cambio = this.pendiente();
    if (!cambio || this.guardando() || this.esPropia(cambio.usuario)) return;
    this.guardando.set(true); this.error.set(null);
    const { usuario, accion } = cambio;
    const respuesta = accion === 'eliminar' ? await this.api.deleteUser(usuario._id)
      : accion === 'activar' ? await this.api.toggleUserActive(usuario._id, true)
      : await this.api.updateUserRole(usuario._id, accion);
    this.guardando.set(false);
    if (!respuesta.ok) { this.error.set(mensajeError(respuesta, 'No se pudo actualizar la cuenta.')); return; }
    this.pendiente.set(null);
    this.aviso.set(accion === 'eliminar' ? 'Acceso eliminado. Los pedidos se conservan; puedes reactivar la cuenta desde Inactivos.' : 'Cuenta actualizada. El cambio de rol se aplica al iniciar sesión nuevamente.');
    await this.cargar();
  }
  readonly usuarios = signal<UsuarioAdmin[]>([]);
  readonly cargando = signal(false);
  readonly error = signal<string | null>(null);
  readonly pagina = signal(1);
  readonly paginas = signal(0);
  readonly total = signal(0);
  readonly formatearFecha = formatearFecha;
  busqueda = '';
  private consulta = '';

  ngOnInit(): void { void this.cargar(); }

  async buscar(): Promise<void> {
    if (this.cargando() || this.guardando()) return;
    this.consulta = this.busqueda.trim();
    await this.cargar(1);
  }

  async cargar(page = this.pagina()): Promise<void> {
    if (this.cargando() || this.guardando()) return;
    this.cargando.set(true);
    this.error.set(null);
    const response = await this.api.getUsers({ page, limit: 20, ...(this.consulta ? { search: this.consulta } : {}), ...(this.filtroRol ? { role: this.filtroRol } : {}), ...(this.filtroActivo ? { activo: this.filtroActivo } : {}) });
    this.cargando.set(false);
    if (!response.ok) {
      this.error.set(mensajeError(response, 'No se pudieron cargar las personas registradas.'));
      return;
    }
    if (!(response.data?.users?.length) && page > 1) { await this.cargar(page - 1); return; }
    this.usuarios.set(response.data?.users ?? []);
    this.pagina.set(response.data?.page ?? page);
    this.paginas.set(response.data?.pages ?? 0);
    this.total.set(response.data?.total ?? 0);
  }
}
