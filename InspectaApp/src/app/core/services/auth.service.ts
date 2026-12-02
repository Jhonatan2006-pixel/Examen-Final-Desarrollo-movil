import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Preferences } from '@capacitor/preferences';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../environments/environment';
import { LoginResponse, Perfil } from '../models';

const CLAVE_TOKEN = 'inspecta.token';
const CLAVE_USUARIO = 'inspecta.usuario';

/**
 * Maneja la sesión: login contra el backend, persistencia del token con
 * Capacitor Preferences y cierre de sesión.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);

  private readonly _token = signal<string | null>(null);
  private readonly _usuario = signal<Perfil | null>(null);

  readonly token = this._token.asReadonly();
  readonly usuario = this._usuario.asReadonly();
  readonly nombreInspector = computed(() => this._usuario()?.nombre_completo ?? 'Inspector');
  /** Iniciales para el avatar (máximo 2 letras). */
  readonly iniciales = computed(() => {
    const partes = this.nombreInspector().trim().split(/\s+/).filter(Boolean);
    const letras = partes.length > 1 ? partes[0][0] + partes[1][0] : (partes[0] ?? 'I').slice(0, 2);
    return letras.toUpperCase();
  });

  /** Restaura la sesión guardada en el dispositivo (se ejecuta al iniciar la app). */
  async cargarSesion(): Promise<void> {
    const [{ value: token }, { value: usuario }] = await Promise.all([
      Preferences.get({ key: CLAVE_TOKEN }),
      Preferences.get({ key: CLAVE_USUARIO }),
    ]);
    if (token && !this.tokenExpirado(token)) {
      this._token.set(token);
      this._usuario.set(usuario ? (JSON.parse(usuario) as Perfil) : null);
    } else if (token) {
      await this.cerrarSesion();
    }
  }

  async login(correo: string, password: string): Promise<Perfil> {
    const respuesta = await firstValueFrom(
      this.http.post<LoginResponse>(`${environment.apiUrl}/auth/login`, { correo, password }),
    );
    await Preferences.set({ key: CLAVE_TOKEN, value: respuesta.token });
    await this.guardarUsuario(respuesta.usuario);
    this._token.set(respuesta.token);
    return respuesta.usuario;
  }

  /** Elimina el token almacenado y los datos del usuario. */
  async cerrarSesion(): Promise<void> {
    await Promise.all([Preferences.remove({ key: CLAVE_TOKEN }), Preferences.remove({ key: CLAVE_USUARIO })]);
    this._token.set(null);
    this._usuario.set(null);
  }

  /** Actualiza el usuario en memoria y en el almacenamiento (p. ej. tras editar el perfil). */
  async guardarUsuario(usuario: Perfil): Promise<void> {
    this._usuario.set(usuario);
    await Preferences.set({ key: CLAVE_USUARIO, value: JSON.stringify(usuario) });
  }

  /** Hay sesión válida si existe un token y no ha expirado. */
  sesionValida(): boolean {
    const token = this._token();
    return !!token && !this.tokenExpirado(token);
  }

  /** Lee el campo exp del JWT (sin verificar la firma: eso lo hace el backend). */
  private tokenExpirado(token: string): boolean {
    try {
      const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(base64)) as { exp?: number };
      return typeof payload.exp === 'number' && payload.exp * 1000 <= Date.now();
    } catch {
      return true;
    }
  }
}
