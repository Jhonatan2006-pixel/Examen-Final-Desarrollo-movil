import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** Functional guard: solo deja pasar si hay una sesión válida; si no, redirige al login. */
export const authGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.sesionValida() ? true : router.createUrlTree(['/login']);
};

/** Evita mostrar el login si ya existe una sesión válida. */
export const invitadoGuard: CanActivateFn = () => {
  const auth = inject(AuthService);
  const router = inject(Router);
  return auth.sesionValida() ? router.createUrlTree(['/inspecciones']) : true;
};
