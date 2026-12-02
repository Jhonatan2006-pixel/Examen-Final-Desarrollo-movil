import type { Routes } from '@angular/router';
import { authGuard, invitadoGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  {
    path: 'login',
    canActivate: [invitadoGuard],
    loadComponent: () => import('./pages/login/login.page').then((m) => m.LoginPage),
  },
  {
    path: 'inspecciones',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/inspecciones/inspecciones.page').then((m) => m.InspeccionesPage),
  },
  {
    path: 'inspecciones/nueva',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/inspeccion-form/inspeccion-form.page').then((m) => m.InspeccionFormPage),
  },
  {
    path: 'inspecciones/:id',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/inspeccion-detalle/inspeccion-detalle.page').then((m) => m.InspeccionDetallePage),
  },
  {
    path: 'perfil',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/perfil/perfil.page').then((m) => m.PerfilPage),
  },
  { path: '', redirectTo: 'inspecciones', pathMatch: 'full' },
  { path: '**', redirectTo: 'inspecciones' },
];
