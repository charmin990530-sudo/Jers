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
    if (this.cargando()) return;
    this.consulta = this.busqueda.trim();
    await this.cargar(1);
  }

  async cargar(page = this.pagina()): Promise<void> {
    if (this.cargando()) return;
    this.cargando.set(true);
    this.error.set(null);
    const response = await this.api.getUsers({ page, limit: 20, ...(this.consulta ? { search: this.consulta } : {}) });
    this.cargando.set(false);
    if (!response.ok) {
      this.error.set(mensajeError(response, 'No se pudieron cargar las personas registradas.'));
      return;
    }
    this.usuarios.set(response.data?.users ?? []);
    this.pagina.set(response.data?.page ?? page);
    this.paginas.set(response.data?.pages ?? 0);
    this.total.set(response.data?.total ?? 0);
  }
}
