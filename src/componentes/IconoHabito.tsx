import { Apple, Bed, Bike, BookOpen, Brain, Droplet, Dumbbell, Footprints, Heart, Leaf, Music, PenLine, Pill, Salad, Star, Sun, type LucideIcon } from "lucide-react";

export const ICONOS_HABITO: Record<string, LucideIcon> = {
  estrella: Star,
  agua: Droplet,
  libro: BookOpen,
  pesas: Dumbbell,
  pasos: Footprints,
  bici: Bike,
  sueno: Bed,
  fruta: Apple,
  ensalada: Salad,
  mente: Brain,
  pastilla: Pill,
  musica: Music,
  escritura: PenLine,
  hoja: Leaf,
  sol: Sun,
  corazon: Heart,
};

export function estiloIconoHabito(color: string) {
  const tinta = `color-mix(in srgb, ${color} 75%, black)`;
  return { color: tinta, borderColor: tinta, backgroundColor: `color-mix(in srgb, ${color} 20%, white)` };
}

export function IconoHabito({ nombre, color, tintado = false }: { nombre: string; color: string; tintado?: boolean }) {
  const Icono = ICONOS_HABITO[nombre] ?? Star;
  return (
    <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-md border border-gray-200 bg-white"
      style={tintado ? estiloIconoHabito(color) : { color }}>
      <Icono size={17} fill="currentColor" />
    </span>
  );
}
