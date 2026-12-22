import { useEffect, useState } from "react";
import { addDays, startOfDay } from "date-fns";

export function useHoyLocal() {
  const [hoy, setHoy] = useState(() => startOfDay(new Date()));
  useEffect(() => {
    const actualizar = () => {
      const fecha = startOfDay(new Date());
      setHoy((anterior) => +anterior === +fecha ? anterior : fecha);
    };
    const reloj = window.setTimeout(actualizar, Math.max(1, +addDays(hoy, 1) - Date.now()));
    window.addEventListener("focus", actualizar);
    return () => {
      window.clearTimeout(reloj);
      window.removeEventListener("focus", actualizar);
    };
  }, [hoy]);
  return hoy;
}
