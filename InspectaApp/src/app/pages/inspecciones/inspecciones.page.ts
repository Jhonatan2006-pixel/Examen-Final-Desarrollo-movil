import { Component, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonButton,
  IonButtons,
  IonCard,
  IonChip,
  IonContent,
  IonFab,
  IonFabButton,
  IonHeader,
  IonIcon,
  IonLabel,
  IonRefresher,
  IonRefresherContent,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonSkeletonText,
  IonTitle,
  IonToolbar,
  RefresherCustomEvent,
  ViewWillEnter,
} from '@ionic/angular';
import { environment } from '../../../environments/environment';
import {
  COLOR_SEVERIDAD,
  ETIQUETA_ESTADO,
  ETIQUETA_SEVERIDAD,
  Estado,
  Inspeccion,
} from '../../core/models';
import { AuthService } from '../../core/services/auth.service';
import { InspeccionesService } from '../../core/services/inspecciones.service';
import { UiService } from '../../core/services/ui.service';

type FiltroEstado = 'TODAS' | Estado;

/** Pantalla principal: listado de inspecciones del inspector autenticado. */
@Component({
  selector: 'app-inspecciones',
  templateUrl: 'inspecciones.page.html',
  styleUrls: ['inspecciones.page.scss'],
  imports: [
    DatePipe,
    RouterLink,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonContent,
    IonSearchbar,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    IonRefresher,
    IonRefresherContent,
    IonCard,
    IonChip,
    IonSkeletonText,
    IonFab,
    IonFabButton,
  ],
})
export class InspeccionesPage implements ViewWillEnter {
  private readonly servicio = inject(InspeccionesService);
  private readonly auth = inject(AuthService);
  private readonly ui = inject(UiService);
  private readonly router = inject(Router);

  readonly carne = environment.carne;
  readonly nombreInspector = this.auth.nombreInspector;
  readonly iniciales = this.auth.iniciales;

  readonly inspecciones = signal<Inspeccion[]>([]);
  /** Todas las inspecciones (sin filtro) para el resumen superior. */
  private readonly todas = signal<Inspeccion[]>([]);
  readonly resumen = computed(() => {
    const lista = this.todas();
    return {
      total: lista.length,
      conformes: lista.filter((i) => i.estado === 'CONFORME').length,
      noConformes: lista.filter((i) => i.estado === 'NO_CONFORME').length,
      criticas: lista.filter((i) => i.severidad === 'CRITICA').length,
    };
  });
  readonly cargando = signal(true);
  readonly filtroEstado = signal<FiltroEstado>('TODAS');
  readonly busqueda = signal('');

  readonly etiquetaEstado = ETIQUETA_ESTADO;
  readonly etiquetaSeveridad = ETIQUETA_SEVERIDAD;
  readonly colorSeveridad = COLOR_SEVERIDAD;
  readonly esqueletos = [1, 2, 3];

  /** Filtro local por nombre del sitio o código de inspección (ion-searchbar). */
  readonly filtradas = computed(() => {
    const texto = this.busqueda().trim().toLowerCase();
    if (!texto) return this.inspecciones();
    return this.inspecciones().filter(
      (i) => i.sitio.toLowerCase().includes(texto) || i.codigo.toLowerCase().includes(texto),
    );
  });

  ionViewWillEnter(): void {
    // Se recarga cada vez que se entra a la pantalla (p. ej. al volver de crear o eliminar).
    void this.cargar();
  }

  /** Obtiene las inspecciones del backend; el segmento se envía como ?estado=. */
  async cargar(): Promise<void> {
    this.cargando.set(true);
    try {
      const filtro = this.filtroEstado();
      if (filtro === 'TODAS') {
        const datos = await firstValueFrom(this.servicio.listar(null));
        this.inspecciones.set(datos);
        this.todas.set(datos);
      } else {
        const [datos, todas] = await Promise.all([
          firstValueFrom(this.servicio.listar(filtro)),
          firstValueFrom(this.servicio.listar(null)),
        ]);
        this.inspecciones.set(datos);
        this.todas.set(todas);
      }
    } catch (error) {
      await this.ui.toast(this.ui.mensajeDeError(error, 'No se pudieron cargar las inspecciones.'), 'error');
    } finally {
      this.cargando.set(false);
    }
  }

  async refrescar(event: RefresherCustomEvent): Promise<void> {
    await this.cargar();
    await event.target.complete();
  }

  cambiarEstado(valor: unknown): void {
    this.filtroEstado.set((valor as FiltroEstado) ?? 'TODAS');
    void this.cargar();
  }

  buscar(valor: string | null | undefined): void {
    this.busqueda.set(valor ?? '');
  }

  async cerrarSesion(): Promise<void> {
    const confirmar = await this.ui.confirmar('Cerrar sesión', '¿Desea salir de InspectaApp?', 'Salir');
    if (!confirmar) return;
    await this.auth.cerrarSesion();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
    await this.ui.toast('Sesión cerrada.', 'info');
  }
}
