import { Injectable, inject } from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { AlertController, LoadingController, ToastController } from '@ionic/angular';
import { ApiError } from '../models';

/** Utilidades de interfaz: ion-toast, ion-loading e ion-alert. */
@Injectable({ providedIn: 'root' })
export class UiService {
  private readonly toastCtrl = inject(ToastController);
  private readonly loadingCtrl = inject(LoadingController);
  private readonly alertCtrl = inject(AlertController);

  async toast(mensaje: string, tipo: 'exito' | 'error' | 'info' = 'info', duracion = 2500): Promise<void> {
    const toast = await this.toastCtrl.create({
      message: mensaje,
      duration: duracion,
      position: 'bottom',
      color: tipo === 'exito' ? 'success' : tipo === 'error' ? 'danger' : 'dark',
      icon:
        tipo === 'exito' ? 'checkmark-circle-outline' : tipo === 'error' ? 'alert-circle-outline' : undefined,
      buttons: [{ icon: 'close', role: 'cancel' }],
    });
    await toast.present();
  }

  /** Muestra un ion-loading mientras se ejecuta la tarea y lo cierra al terminar. */
  async conCarga<T>(mensaje: string, tarea: () => Promise<T>): Promise<T> {
    const loading = await this.loadingCtrl.create({ message: mensaje, spinner: 'crescent' });
    await loading.present();
    try {
      return await tarea();
    } finally {
      await loading.dismiss();
    }
  }

  async confirmar(titulo: string, mensaje: string, textoAceptar = 'Aceptar'): Promise<boolean> {
    const alert = await this.alertCtrl.create({
      header: titulo,
      message: mensaje,
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        { text: textoAceptar, role: 'confirm', cssClass: 'alert-boton-peligro' },
      ],
    });
    await alert.present();
    const { role } = await alert.onDidDismiss();
    return role === 'confirm';
  }

  async alerta(titulo: string, mensaje: string): Promise<void> {
    const alert = await this.alertCtrl.create({ header: titulo, message: mensaje, buttons: ['Entendido'] });
    await alert.present();
    await alert.onDidDismiss();
  }

  /** Traduce un error HTTP a un mensaje legible para el usuario. */
  mensajeDeError(error: unknown, porDefecto = 'Ocurrió un error inesperado.'): string {
    if (error instanceof HttpErrorResponse) {
      if (error.status === 0) return 'No se pudo conectar con el servidor. Verifique su conexión.';
      const cuerpo = error.error as ApiError | null;
      if (cuerpo?.errores) return Object.values(cuerpo.errores).join(' ');
      if (cuerpo?.mensaje) return cuerpo.mensaje;
    }
    return porDefecto;
  }
}
