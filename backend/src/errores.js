/** Error HTTP con código de estado y, opcionalmente, errores por campo. */
export class HttpError extends Error {
  constructor(status, mensaje, errores) {
    super(mensaje);
    this.status = status;
    this.errores = errores;
  }
}

/** 422 Unprocessable Entity con el detalle de cada campo inválido. */
export function errorValidacion(errores) {
  return new HttpError(422, 'Los datos enviados no son válidos.', errores);
}
