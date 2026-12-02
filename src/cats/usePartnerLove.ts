import { useEffect } from 'react';
import { feel, setLoveAllowed } from './catBus';

const FIRST_MS = 3000;
const MIN_MS = 30_000;
const MAX_MS = 60_000;

/**
 * En la cuenta de mi pololo sale un gatito enamorado al entrar y después cada 30 a 60 s, mientras la
 * pestaña está a la vista. Le sale siempre, aunque deje "cuánto gatito" en 0 %, y también al agregar
 * algo a la wishlist. Él no tiene que activar nada: la app lo reconoce por su rol. A nadie más le sale
 * el gatito enamorado (catBus lo ignora si no es él).
 */
export function usePartnerLove(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    setLoveAllowed(true);
    let timer: ReturnType<typeof setTimeout>;
    const schedule = (ms: number) => {
      timer = setTimeout(() => {
        if (document.visibilityState === 'visible') feel('enamorado', { force: true });
        schedule(MIN_MS + Math.random() * (MAX_MS - MIN_MS));
      }, ms);
    };
    schedule(FIRST_MS);
    return () => {
      clearTimeout(timer);
      setLoveAllowed(false);
    };
  }, [enabled]);
}
