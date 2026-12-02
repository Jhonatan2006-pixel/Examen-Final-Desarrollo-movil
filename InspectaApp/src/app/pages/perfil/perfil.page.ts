import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonList,
  IonTitle,
  IonToolbar,
  ViewWillEnter,
} from '@ionic/angular';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { PerfilService } from '../../core/services/perfil.service';
import { UiService } from '../../core/services/ui.service';

/** Perfil del inspector con formulario basado en plantilla (template-driven). */
@Component({
  selector: 'app-perfil',
  templateUrl: 'perfil.page.html',
  styleUrls: ['perfil.page.scss'],
  imports: [
    FormsModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonContent,
    IonList,
    IonItem,
    IonInput,
    IonButton,
    IonIcon,
  ],
})
export class PerfilPage implements ViewWillEnter {
  private readonly perfilService = inject(PerfilService);
  private readonly auth = inject(AuthService);
  private readonly ui = inject(UiService);
  private readonly router = inject(Router);

  readonly iniciales = this.auth.iniciales;
  readonly carne = environment.carne;

  // Modelo del formulario (signals enlazados con [(ngModel)]).
  readonly correo = signal('');
  readonly nombreCompleto = signal('');
  readonly telefono = signal('');
  readonly cargo = signal('');
  readonly zonaAsignada = signal('');
  readonly guardando = signal(false);
  readonly cargado = signal(false);

  readonly patronTelefono = '^[0-9+\\-\\s]{8,15}$';

  ionViewWillEnter(): void {
    void this.cargar();
  }

  async cargar(): Promise<void> {
    try {
      const perfil = await this.ui.conCarga('Cargando perfil...', () =>
        firstValueFrom(this.perfilService.obtener()),
      );
      this.correo.set(perfil.correo);
      this.nombreCompleto.set(perfil.nombre_completo);
      this.telefono.set(perfil.telefono);
      this.cargo.set(perfil.cargo);
      this.zonaAsignada.set(perfil.zona_asignada);
      this.cargado.set(true);
    } catch (error) {
      await this.ui.toast(this.ui.mensajeDeError(error, 'No se pudo cargar el perfil.'), 'error');
    }
  }

  async guardar(form: NgForm): Promise<void> {
    if (form.invalid || this.guardando()) return;
    this.guardando.set(true);
    try {
      const perfil = await this.ui.conCarga('Guardando cambios...', () =>
        firstValueFrom(
          this.perfilService.actualizar({
            nombre_completo: this.nombreCompleto().trim(),
            telefono: this.telefono().trim(),
            cargo: this.cargo().trim(),
            zona_asignada: this.zonaAsignada().trim(),
          }),
        ),
      );
      await this.auth.guardarUsuario(perfil);
      form.control.markAsPristine();
      await this.ui.toast('Perfil actualizado correctamente.', 'exito');
    } catch (error) {
      await this.ui.toast(this.ui.mensajeDeError(error, 'No se pudo actualizar el perfil.'), 'error', 3500);
    } finally {
      this.guardando.set(false);
    }
  }

  async cerrarSesion(): Promise<void> {
    const confirmar = await this.ui.confirmar('Cerrar sesión', '¿Desea salir de InspectaApp?', 'Salir');
    if (!confirmar) return;
    await this.auth.cerrarSesion();
    await this.router.navigateByUrl('/login', { replaceUrl: true });
    await this.ui.toast('Sesión cerrada.', 'info');
  }
}
