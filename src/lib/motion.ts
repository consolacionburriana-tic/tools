// Transición estándar de pasos de asistente (formularios públicos). Una sola física
// para toda la plataforma: deslizamiento vertical corto con la curva fuerte (la misma que
// `--ease-fuerte` de globals.css). Va con `AnimatePresence mode="wait"`, así que salida y
// entrada se suman: la salida es más corta (120 ms) para que el paso siguiente llegue antes
// (≈340 ms en total; con 220 + 220 y easeOut se notaba la espera entre paso y paso).
const EASE_FUERTE = [0.23, 1, 0.32, 1] as const;

export const stepAnim = {
  initial: { opacity: 0, y: 10 },
  animate: { opacity: 1, y: 0, transition: { duration: 0.22, ease: EASE_FUERTE } },
  exit: { opacity: 0, y: -6, transition: { duration: 0.12, ease: 'easeIn' as const } },
} as const;
