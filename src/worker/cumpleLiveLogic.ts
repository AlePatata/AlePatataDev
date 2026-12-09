// Lógica pura de /cum en vivo (plan/20-cumple-en-vivo.md)

/** Máximo de conexiones abiertas a la vez en el objeto; pasado eso la página muestra "Sin conexión". */
export const MAX_CONNECTIONS = 500;

/**
 * Cuándo es la próxima medianoche en Chile después de `now` (ms), para que el objeto mande el Wordle del
 * día nuevo. En los días de cambio de hora puede caer una hora corrida; la alarma revisa la fecha y, si
 * todavía no cambió, se vuelve a programar.
 */
export function nextChileMidnight(now: number): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Santiago',
    hourCycle: 'h23',
    hour: 'numeric',
    minute: 'numeric',
    second: 'numeric',
  }).formatToParts(new Date(now));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const sinceMidnight = ((get('hour') * 60 + get('minute')) * 60 + get('second')) * 1000 + (now % 1000);
  return now - sinceMidnight + 24 * 3600 * 1000;
}
