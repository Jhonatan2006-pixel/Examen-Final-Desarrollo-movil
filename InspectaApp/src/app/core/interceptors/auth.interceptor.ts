import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { UiService } from '../services/ui.service';

/**
 * Agrega "Authorization: Bearer <token>" a cada petición dirigida al API.
 * Si el backend responde 401 (token inválido/expirado), cierra la sesión y vuelve al login.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const ui = inject(UiService);

  const token = auth.token();
  const esApi = req.url.startsWith(environment.apiUrl);
  const solicitud =
    token && esApi ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;

  return next(solicitud).pipe(
    catchError((error: unknown) => {
      const esLogin = req.url.endsWith('/auth/login');
      if (esApi && !esLogin && error instanceof HttpErrorResponse && error.status === 401) {
        void auth.cerrarSesion().then(async () => {
          await router.navigateByUrl('/login', { replaceUrl: true });
          await ui.toast('Su sesión expiró. Ingrese nuevamente.', 'error');
        });
      }
      return throwError(() => error);
    }),
  );
};
