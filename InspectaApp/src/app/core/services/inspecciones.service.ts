import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Estado, Inspeccion, InspeccionDetalle, NuevaInspeccion, TipoInspeccion } from '../models';

@Injectable({ providedIn: 'root' })
export class InspeccionesService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiUrl}/inspecciones`;

  /** Catálogo de tipos de inspección (no está escrito de forma fija en la app). */
  tipos(): Observable<TipoInspeccion[]> {
    return this.http.get<TipoInspeccion[]>(`${environment.apiUrl}/tipos-inspeccion`);
  }

  listar(estado?: Estado | null): Observable<Inspeccion[]> {
    const params = estado ? new HttpParams().set('estado', estado) : undefined;
    return this.http.get<Inspeccion[]>(this.url, { params });
  }

  obtener(id: number | string): Observable<InspeccionDetalle> {
    return this.http.get<InspeccionDetalle>(`${this.url}/${id}`);
  }

  /**
   * Envía los datos y las fotografías como multipart/form-data.
   * Las fotos se mandan como archivos binarios en el campo "fotos".
   */
  crear(datos: NuevaInspeccion, fotos: Blob[]): Observable<InspeccionDetalle> {
    const form = new FormData();
    form.append('sitio', datos.sitio);
    form.append('tipo_id', String(datos.tipo_id));
    form.append('fecha', datos.fecha);
    form.append('estado', datos.estado);
    if (datos.severidad) form.append('severidad', datos.severidad);
    form.append('observaciones', datos.observaciones);
    form.append('requiere_seguimiento', String(datos.requiere_seguimiento));
    if (datos.fecha_seguimiento) form.append('fecha_seguimiento', datos.fecha_seguimiento);
    fotos.forEach((foto, i) => form.append('fotos', foto, `evidencia-${i + 1}.jpg`));
    // No se fija Content-Type: el navegador agrega el boundary de multipart automáticamente.
    return this.http.post<InspeccionDetalle>(this.url, form);
  }

  eliminar(id: number): Observable<{ mensaje: string; codigo: string }> {
    return this.http.delete<{ mensaje: string; codigo: string }>(`${this.url}/${id}`);
  }
}
