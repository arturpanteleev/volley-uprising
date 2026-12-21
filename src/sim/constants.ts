/** Размеры и физика в метрах/секундах. x — вдоль площадки (сетка на x=0), y — поперёк, z — высота. */
export const C = {
  HALF_LEN: 6,
  HALF_WID: 3,
  NET_H: 2.24,
  G: 10,
  BALL_R: 0.17,
  RUN_OUT: 2.6,
  PLAYER_SPEED: 5.6,
  JUMP_V: 4.8,
  REACH: 1.3,
  HAND_Z: 2.35,
  IDEAL_Z: 1.1,
  DIVE_SPEED: 9.5,
  DIVE_TIME: 0.28,
  DOWN_TIME: 0.42,
  STAMINA_MAX: 100,
  STAMINA_REGEN: 13,
  JUMP_COST: 11,
  DIVE_COST: 26,
  CHARGE_TIME: 0.65,
  STEP: 1 / 120,
} as const;

export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
