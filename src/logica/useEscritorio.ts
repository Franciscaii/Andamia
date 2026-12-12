import { useEffect, useState } from "react";

export function useEscritorio(): boolean {
  const consulta = "(min-width: 1024px)";
  const [escritorio, setEscritorio] = useState(() => typeof window !== "undefined" && window.matchMedia(consulta).matches);
  useEffect(() => {
    const medio = window.matchMedia(consulta);
    const actualizar = () => setEscritorio(medio.matches);
    medio.addEventListener("change", actualizar);
    return () => medio.removeEventListener("change", actualizar);
  }, []);
  return escritorio;
}
