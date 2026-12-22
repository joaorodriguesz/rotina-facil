// Hora do aparelho que anda com a tela aberta (Dia e Início).
import { useEffect, useState } from 'preact/hooks';
import { localNow } from '../../app/day-view';

/** A hora atual anda de meio em meio minuto. */
const TICK_MS = 30_000;

export function useNow() {
  const [now, setNow] = useState(() => localNow());
  useEffect(() => {
    const tick = () => setNow(localNow());
    const timer = setInterval(tick, TICK_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);
  return now;
}
