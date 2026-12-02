import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Fecha local de hoy en formato AAAA-MM-DD. */
export function hoyLocal(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** ion-datetime entrega un ISO (con o sin hora); nos quedamos solo con AAAA-MM-DD. */
export function soloFecha(valor: string | null | undefined): string | null {
  return valor ? valor.slice(0, 10) : null;
}

export function sumarDias(fecha: string, dias: number): string {
  const [a, m, d] = fecha.split('-').map(Number);
  const r = new Date(a, m - 1, d + dias);
  return `${r.getFullYear()}-${String(r.getMonth() + 1).padStart(2, '0')}-${String(r.getDate()).padStart(2, '0')}`;
}

/**
 * Validador personalizado de CONTROL: la fecha de inspección no puede ser futura.
 * Error: { fechaFutura: true }
 */
export const fechaNoFuturaValidator: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const fecha = soloFecha(control.value as string | null);
  if (!fecha) return null; // De "obligatorio" se encarga Validators.required.
  return fecha > hoyLocal() ? { fechaFutura: true } : null;
};

/**
 * Validador personalizado de GRUPO: si se requiere seguimiento, la fecha de
 * seguimiento debe ser posterior a la fecha de inspección.
 * Error en el grupo: { seguimientoNoPosterior: true }
 */
export const seguimientoPosteriorValidator: ValidatorFn = (grupo: AbstractControl): ValidationErrors | null => {
  const requiere = grupo.get('requiereSeguimiento')?.value as boolean | undefined;
  const fecha = soloFecha(grupo.get('fecha')?.value as string | null);
  const seguimiento = grupo.get('fechaSeguimiento');
  const fechaSeg = soloFecha(seguimiento?.value as string | null);

  if (!requiere || !fecha || !fechaSeg || seguimiento?.disabled) return null;
  return fechaSeg <= fecha ? { seguimientoNoPosterior: true } : null;
};

/**
 * Validador de cantidad de fotografías (mínimo/máximo). El mínimo cambia
 * dinámicamente: 2 si la severidad es Crítica, 1 en los demás casos.
 */
export function cantidadFotosValidator(minimo: number, maximo: number): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const cantidad = (control.value as unknown[] | null)?.length ?? 0;
    if (cantidad < minimo) return { fotosMinimas: { requeridas: minimo, actuales: cantidad } };
    if (cantidad > maximo) return { fotosMaximas: { permitidas: maximo, actuales: cantidad } };
    return null;
  };
}
