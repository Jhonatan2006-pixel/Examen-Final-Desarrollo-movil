import { Component, inject, signal } from '@angular/core';
import { FormsModule, NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton,
  IonContent,
  IonIcon,
  IonInput,
  IonInputPasswordToggle,
  IonItem,
  IonList,
  IonNote,
} from '@ionic/angular';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../core/services/auth.service';
import { UiService } from '../../core/services/ui.service';

/** Login con formulario basado en plantilla (template-driven): ngModel + ngForm. */
@Component({
  selector: 'app-login',
  templateUrl: 'login.page.html',
  styleUrls: ['login.page.scss'],
  imports: [FormsModule, IonContent, IonList, IonItem, IonInput, IonInputPasswordToggle, IonButton, IonIcon, IonNote],
})
export class LoginPage {
  private readonly auth = inject(AuthService);
  private readonly ui = inject(UiService);
  private readonly router = inject(Router);

  readonly carne = environment.carne;
  readonly enviando = signal(false);

  correo = '';
  password = '';

  async ingresar(form: NgForm): Promise<void> {
    if (form.invalid || this.enviando()) return;
    this.enviando.set(true);
    try {
      const usuario = await this.ui.conCarga('Iniciando sesión...', () =>
        this.auth.login(this.correo.trim(), this.password),
      );
      form.resetForm();
      await this.router.navigateByUrl('/inspecciones', { replaceUrl: true });
      await this.ui.toast(`Bienvenido, ${usuario.nombre_completo}`, 'exito');
    } catch (error) {
      await this.ui.toast(this.ui.mensajeDeError(error, 'No se pudo iniciar sesión.'), 'error', 3500);
    } finally {
      this.enviando.set(false);
    }
  }
}
