import { Component, inject, input, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonChip,
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonModal,
  IonRow,
  IonSkeletonText,
  IonTitle,
  IonToolbar,
  NavController,
  ViewWillEnter,
} from '@ionic/angular';
import {
  COLOR_SEVERIDAD,
  ETIQUETA_ESTADO,
  ETIQUETA_SEVERIDAD,
  Fotografia,
  InspeccionDetalle,
} from '../../core/models';
import { InspeccionesService } from '../../core/services/inspecciones.service';
import { UiService } from '../../core/services/ui.service';

/** Detalle de una inspección, recibida por parámetro de ruta (/inspecciones/:id). */
@Component({
  selector: 'app-inspeccion-detalle',
  templateUrl: 'inspeccion-detalle.page.html',
  styleUrls: ['inspeccion-detalle.page.scss'],
  imports: [
    DatePipe,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonButton,
    IonIcon,
    IonContent,
    IonList,
    IonListHeader,
    IonItem,
    IonLabel,
    IonChip,
    IonGrid,
    IonRow,
    IonCol,
    IonModal,
    IonSkeletonText,
  ],
})
export class InspeccionDetallePage implements ViewWillEnter {
  private readonly servicio = inject(InspeccionesService);
  private readonly ui = inject(UiService);
  private readonly nav = inject(NavController);

  /** Parámetro de ruta :id (enlazado con withComponentInputBinding). */
  readonly id = input.required<string>();

  readonly inspeccion = signal<InspeccionDetalle | null>(null);
  readonly fotoAmpliada = signal<Fotografia | null>(null);

  readonly etiquetaEstado = ETIQUETA_ESTADO;
  readonly etiquetaSeveridad = ETIQUETA_SEVERIDAD;
  readonly colorSeveridad = COLOR_SEVERIDAD;

  ionViewWillEnter(): void {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    try {
      this.inspeccion.set(await firstValueFrom(this.servicio.obtener(this.id())));
    } catch (error) {
      // Identificador inexistente (404) o de otro usuario (403): avisar y regresar al listado.
      const status = error instanceof HttpErrorResponse ? error.status : 0;
      const mensaje =
        status === 404 || status === 403
          ? 'La inspección solicitada no existe o no le pertenece.'
          : this.ui.mensajeDeError(error, 'No se pudo cargar la inspección.');
      await this.ui.toast(mensaje, 'error', 3000);
      if (status !== 401) await this.nav.navigateBack('/inspecciones');
    }
  }

  ampliar(foto: Fotografia): void {
    this.fotoAmpliada.set(foto);
  }

  cerrarFoto(): void {
    this.fotoAmpliada.set(null);
  }

  async eliminar(): Promise<void> {
    const insp = this.inspeccion();
    if (!insp) return;
    const confirmar = await this.ui.confirmar(
      'Eliminar inspección',
      `¿Está seguro de eliminar la inspección ${insp.codigo}? Esta acción no se puede deshacer.`,
      'Eliminar',
    );
    if (!confirmar) return;

    try {
      await this.ui.conCarga('Eliminando...', () => firstValueFrom(this.servicio.eliminar(insp.id)));
      await this.ui.toast(`Inspección ${insp.codigo} eliminada.`, 'exito');
      await this.nav.navigateBack('/inspecciones');
    } catch (error) {
      await this.ui.toast(this.ui.mensajeDeError(error, 'No se pudo eliminar la inspección.'), 'error');
    }
  }
}
