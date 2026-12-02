import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Camera, CameraErrorCode, EncodingType } from '@capacitor/camera';
import { FotoCapturada } from '../models';

/** Error lanzado cuando el usuario niega el permiso de cámara. */
export class PermisoCamaraDenegadoError extends Error {
  constructor() {
    super(
      'InspectaApp necesita acceso a la cámara para capturar la evidencia fotográfica. ' +
        'Habilítelo en Ajustes > Aplicaciones > InspectaApp > Permisos > Cámara.',
    );
  }
}

/** Parámetros de optimización: calidad JPEG y dimensiones máximas de la imagen. */
export const OPCIONES_FOTO = {
  quality: 60,
  targetWidth: 1280,
  targetHeight: 1280,
} as const;

@Injectable({ providedIn: 'root' })
export class CamaraService {
  /**
   * Verifica/solicita el permiso de cámara (solo en dispositivo nativo).
   * Devuelve true si la cámara puede usarse.
   */
  async asegurarPermiso(): Promise<boolean> {
    if (!Capacitor.isNativePlatform()) return true;

    let estado = await Camera.checkPermissions();
    if (estado.camera !== 'granted' && estado.camera !== 'limited') {
      estado = await Camera.requestPermissions({ permissions: ['camera'] });
    }
    return estado.camera === 'granted' || estado.camera === 'limited';
  }

  /**
   * Abre la cámara del dispositivo con @capacitor/camera y devuelve la foto,
   * o null si el usuario canceló la captura.
   */
  async tomarFoto(): Promise<FotoCapturada | null> {
    if (!(await this.asegurarPermiso())) throw new PermisoCamaraDenegadoError();

    try {
      const foto = await Camera.takePhoto({
        quality: OPCIONES_FOTO.quality, // Compresión JPEG (0-100)
        targetWidth: OPCIONES_FOTO.targetWidth, // Ancho máximo en px
        targetHeight: OPCIONES_FOTO.targetHeight, // Alto máximo en px
        encodingType: EncodingType.JPEG,
        correctOrientation: true,
        saveToGallery: false,
      });
      if (!foto.webPath) throw new Error('La cámara no devolvió la imagen.');
      return { webPath: foto.webPath };
    } catch (error) {
      const { code, message } = (error ?? {}) as { code?: string; message?: string };
      if (code === CameraErrorCode.TakePhotoCancelled || /cancel/i.test(message ?? '')) return null;
      if (code === CameraErrorCode.CameraPermissionDenied) throw new PermisoCamaraDenegadoError();
      throw error;
    }
  }

  /** Lee el archivo local de la foto como Blob para enviarlo en multipart/form-data. */
  async aBlob(foto: FotoCapturada): Promise<Blob> {
    const respuesta = await fetch(foto.webPath);
    return respuesta.blob();
  }
}
