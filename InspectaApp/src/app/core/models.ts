// Modelos que reflejan las respuestas del API REST.

export type Estado = 'CONFORME' | 'NO_CONFORME';
export type Severidad = 'BAJA' | 'MEDIA' | 'ALTA' | 'CRITICA';

export interface Perfil {
  id: number;
  correo: string;
  nombre_completo: string;
  telefono: string;
  cargo: string;
  zona_asignada: string;
}

export type PerfilEditable = Pick<Perfil, 'nombre_completo' | 'telefono' | 'cargo' | 'zona_asignada'>;

export interface LoginResponse {
  token: string;
  usuario: Perfil;
  carne: string;
}

export interface TipoInspeccion {
  id: number;
  nombre: string;
  descripcion: string;
  icono: string;
}

export interface Fotografia {
  id: number;
  orden: number;
  url: string;
}

export interface Inspeccion {
  id: number;
  codigo: string;
  sitio: string;
  tipo: Pick<TipoInspeccion, 'id' | 'nombre' | 'icono'>;
  fecha: string;
  estado: Estado;
  severidad: Severidad | null;
  observaciones: string;
  requiere_seguimiento: boolean;
  fecha_seguimiento: string | null;
  portada_url: string | null;
  total_fotos: number;
  creado_en: string;
}

export interface InspeccionDetalle extends Inspeccion {
  fotos: Fotografia[];
}

/** Datos que la app envía al crear una inspección (las fotos van aparte como archivos). */
export interface NuevaInspeccion {
  sitio: string;
  tipo_id: number;
  fecha: string;
  estado: Estado;
  severidad: Severidad | null;
  observaciones: string;
  requiere_seguimiento: boolean;
  fecha_seguimiento: string | null;
}

/** Fotografía capturada con la cámara, aún no enviada al backend. */
export interface FotoCapturada {
  webPath: string;
}

/** Cuerpo de error del API: { mensaje, errores? } */
export interface ApiError {
  mensaje: string;
  errores?: Record<string, string>;
}

export const ETIQUETA_ESTADO: Record<Estado, string> = {
  CONFORME: 'Conforme',
  NO_CONFORME: 'No conforme',
};

export const ETIQUETA_SEVERIDAD: Record<Severidad, string> = {
  BAJA: 'Baja',
  MEDIA: 'Media',
  ALTA: 'Alta',
  CRITICA: 'Crítica',
};

export const COLOR_SEVERIDAD: Record<Severidad, string> = {
  BAJA: 'medium',
  MEDIA: 'warning',
  ALTA: 'alta',
  CRITICA: 'danger',
};
