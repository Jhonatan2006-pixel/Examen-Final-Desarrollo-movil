import { Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { firstValueFrom, map } from 'rxjs';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonDatetime,
  IonDatetimeButton,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonModal,
  IonNote,
  IonRadio,
  IonRadioGroup,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonTitle,
  IonToggle,
  IonToolbar,
  NavController,
} from '@ionic/angular';
import { Estado, FotoCapturada, Severidad, TipoInspeccion } from '../../core/models';
import { CamaraService, PermisoCamaraDenegadoError } from '../../core/services/camara.service';
import { InspeccionesService } from '../../core/services/inspecciones.service';
import { UiService } from '../../core/services/ui.service';
import {
  cantidadFotosValidator,
  fechaNoFuturaValidator,
  hoyLocal,
  seguimientoPosteriorValidator,
  soloFecha,
  sumarDias,
} from '../../core/validators/inspeccion.validators';

const MAX_FOTOS = 3;

/** Controles tipados del formulario (Typed Reactive Forms). */
interface InspeccionFormControls {
  sitio: FormControl<string>;
  tipoId: FormControl<number | null>;
  fecha: FormControl<string>;
  estado: FormControl<Estado | null>;
  severidad: FormControl<Severidad | null>;
  observaciones: FormControl<string>;
  requiereSeguimiento: FormControl<boolean>;
  fechaSeguimiento: FormControl<string | null>;
  fotos: FormControl<FotoCapturada[]>;
}

@Component({
  selector: 'app-inspeccion-form',
  templateUrl: 'inspeccion-form.page.html',
  styleUrls: ['inspeccion-form.page.scss'],
  imports: [
    ReactiveFormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonButton,
    IonContent,
    IonList,
    IonListHeader,
    IonItem,
    IonLabel,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonDatetime,
    IonDatetimeButton,
    IonModal,
    IonRadioGroup,
    IonRadio,
    IonTextarea,
    IonToggle,
    IonIcon,
    IonNote,
  ],
})
export class InspeccionFormPage {
  private readonly fb = inject(FormBuilder);
  private readonly servicio = inject(InspeccionesService);
  private readonly camara = inject(CamaraService);
  private readonly ui = inject(UiService);
  private readonly nav = inject(NavController);

  readonly maxFotos = MAX_FOTOS;
  readonly hoy = hoyLocal();
  readonly tipos = signal<TipoInspeccion[]>([]);
  readonly cargandoTipos = signal(true);
  readonly guardando = signal(false);
  readonly capturando = signal(false);

  readonly form: FormGroup<InspeccionFormControls> = this.fb.group<InspeccionFormControls>(
    {
      sitio: this.fb.nonNullable.control('', [
        Validators.required,
        Validators.minLength(5),
        Validators.maxLength(60),
      ]),
      tipoId: this.fb.control<number | null>(null, Validators.required),
      fecha: this.fb.nonNullable.control(this.hoy, [Validators.required, fechaNoFuturaValidator]),
      estado: this.fb.control<Estado | null>(null, Validators.required),
      severidad: this.fb.control<Severidad | null>(null),
      observaciones: this.fb.nonNullable.control('', Validators.maxLength(500)),
      requiereSeguimiento: this.fb.nonNullable.control(false),
      fechaSeguimiento: this.fb.control<string | null>({ value: null, disabled: true }),
      fotos: this.fb.nonNullable.control<FotoCapturada[]>([], cantidadFotosValidator(1, MAX_FOTOS)),
    },
    { validators: seguimientoPosteriorValidator },
  );

  private readonly c = this.form.controls;

  // Señales derivadas del formulario para la plantilla.
  readonly estado = toSignal(this.c.estado.valueChanges, { initialValue: this.c.estado.value });
  readonly severidad = toSignal(this.c.severidad.valueChanges, { initialValue: this.c.severidad.value });
  readonly requiereSeguimiento = toSignal(this.c.requiereSeguimiento.valueChanges, {
    initialValue: this.c.requiereSeguimiento.value,
  });
  readonly fotos = toSignal(this.c.fotos.valueChanges, { initialValue: this.c.fotos.value });
  readonly formValido = toSignal(this.form.statusChanges.pipe(map((s) => s === 'VALID')), {
    initialValue: this.form.valid,
  });
  readonly minFotos = computed(() => (this.severidad() === 'CRITICA' ? 2 : 1));

  constructor() {
    // Validación condicional dinámica con valueChanges + updateValueAndValidity().
    this.c.estado.valueChanges.pipe(takeUntilDestroyed()).subscribe((estado) => this.reglasPorEstado(estado));
    this.c.severidad.valueChanges.pipe(takeUntilDestroyed()).subscribe((sev) => this.reglasPorSeveridad(sev));
    this.c.requiereSeguimiento.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((requiere) => this.reglasPorSeguimiento(requiere));

    void this.cargarTipos();
  }

  /** No conforme => severidad obligatoria y observaciones obligatorias (mín. 20). */
  private reglasPorEstado(estado: Estado | null): void {
    const { severidad, observaciones } = this.c;
    if (estado === 'NO_CONFORME') {
      severidad.setValidators(Validators.required);
      observaciones.setValidators([Validators.required, Validators.minLength(20), Validators.maxLength(500)]);
    } else {
      severidad.clearValidators();
      severidad.reset(null); // La severidad se oculta y deja de aplicar.
      observaciones.setValidators(Validators.maxLength(500));
    }
    severidad.updateValueAndValidity();
    observaciones.updateValueAndValidity();
  }

  /** Severidad Crítica => mínimo 2 fotografías. */
  private reglasPorSeveridad(severidad: Severidad | null): void {
    const minimo = severidad === 'CRITICA' ? 2 : 1;
    this.c.fotos.setValidators(cantidadFotosValidator(minimo, MAX_FOTOS));
    this.c.fotos.updateValueAndValidity();
  }

  /** Toggle de seguimiento => habilita/deshabilita la fecha de seguimiento. */
  private reglasPorSeguimiento(requiere: boolean): void {
    const ctrl = this.c.fechaSeguimiento;
    if (requiere) {
      ctrl.setValidators(Validators.required);
      ctrl.enable({ emitEvent: false });
      ctrl.setValue(ctrl.value ?? sumarDias(soloFecha(this.c.fecha.value) ?? this.hoy, 7));
    } else {
      ctrl.clearValidators();
      ctrl.reset(null, { emitEvent: false });
      ctrl.disable({ emitEvent: false });
    }
    ctrl.updateValueAndValidity();
  }

  async cargarTipos(): Promise<void> {
    this.cargandoTipos.set(true);
    try {
      this.tipos.set(await firstValueFrom(this.servicio.tipos()));
    } catch (error) {
      await this.ui.toast(this.ui.mensajeDeError(error, 'No se pudieron cargar los tipos de inspección.'), 'error');
    } finally {
      this.cargandoTipos.set(false);
    }
  }

  /** Muestra el error solo si el control fue tocado (touched) o modificado (dirty). */
  mostrarError(nombre: keyof InspeccionFormControls, error?: string): boolean {
    const ctrl = this.form.controls[nombre];
    const visible = ctrl.invalid && (ctrl.touched || ctrl.dirty);
    return error ? visible && ctrl.hasError(error) : visible;
  }

  /** Error del validador de grupo, visible cuando se tocó alguna de las fechas. */
  mostrarErrorSeguimiento(): boolean {
    const { fecha, fechaSeguimiento } = this.c;
    return (
      this.form.hasError('seguimientoNoPosterior') &&
      (fechaSeguimiento.touched || fechaSeguimiento.dirty || fecha.touched || fecha.dirty)
    );
  }

  // ---------- Fotografías ----------

  async tomarFoto(reemplazarIndice?: number): Promise<void> {
    const actuales = this.c.fotos.value;
    if (reemplazarIndice === undefined && actuales.length >= MAX_FOTOS) {
      await this.ui.toast(`Solo se permiten hasta ${MAX_FOTOS} fotografías.`, 'error');
      return;
    }
    this.capturando.set(true);
    try {
      const foto = await this.camara.tomarFoto();
      if (!foto) return; // El usuario canceló.
      const nuevas = [...this.c.fotos.value];
      if (reemplazarIndice === undefined) nuevas.push(foto);
      else nuevas[reemplazarIndice] = foto;
      this.actualizarFotos(nuevas);
    } catch (error) {
      if (error instanceof PermisoCamaraDenegadoError) {
        await this.ui.alerta('Permiso de cámara denegado', error.message);
      } else {
        await this.ui.toast('No se pudo capturar la fotografía.', 'error');
      }
    } finally {
      this.capturando.set(false);
    }
  }

  eliminarFoto(indice: number): void {
    this.actualizarFotos(this.c.fotos.value.filter((_, i) => i !== indice));
  }

  private actualizarFotos(fotos: FotoCapturada[]): void {
    this.c.fotos.setValue(fotos);
    this.c.fotos.markAsDirty();
    this.c.fotos.markAsTouched();
  }

  // ---------- Guardar ----------

  async guardar(): Promise<void> {
    if (this.form.invalid || this.guardando()) {
      this.form.markAllAsTouched();
      return;
    }
    this.guardando.set(true);
    const v = this.form.getRawValue();
    try {
      const creada = await this.ui.conCarga('Guardando inspección...', async () => {
        const blobs = await Promise.all(v.fotos.map((f) => this.camara.aBlob(f)));
        return firstValueFrom(
          this.servicio.crear(
            {
              sitio: v.sitio.trim(),
              tipo_id: v.tipoId!,
              fecha: soloFecha(v.fecha)!,
              estado: v.estado!,
              severidad: v.estado === 'NO_CONFORME' ? v.severidad : null,
              observaciones: v.observaciones.trim(),
              requiere_seguimiento: v.requiereSeguimiento,
              fecha_seguimiento: v.requiereSeguimiento ? soloFecha(v.fechaSeguimiento) : null,
            },
            blobs,
          ),
        );
      });
      await this.ui.alerta(
        'Inspección registrada',
        `La inspección se guardó correctamente con el código ${creada.codigo}.`,
      );
      await this.nav.navigateBack('/inspecciones');
    } catch (error) {
      await this.ui.toast(this.ui.mensajeDeError(error, 'No se pudo guardar la inspección.'), 'error', 4000);
    } finally {
      this.guardando.set(false);
    }
  }
}
