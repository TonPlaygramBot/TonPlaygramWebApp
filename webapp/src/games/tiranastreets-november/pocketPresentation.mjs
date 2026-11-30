const clamp01 = t => Math.min(1, Math.max(0, t));

// Rendering only: the cooked poses do not feed projectile collision or aim.
export function foodSpin(age, serial, kind) {
  const rate = (kind === 'egg' ? 7 : 5) + (serial % 5) * .72;
  return [(serial % 7) * .24 + age * rate, age * (serial % 2 ? 2.1 : -2.1), age * (rate * .64)];
}

export function foodImpact(age, drop, tomato) {
  const start = clamp01(age / .19);
  const spread = 1 - (1 - start) ** 3;
  const fade = 1 - clamp01((age - 4) / 1);
  const angle = drop * 2.399963;
  const reach = drop ? (.11 + (drop % 3) * .048) * spread : 0;
  const size = (drop ? .024 + (drop % 4) * .011 : tomato ? .147 : .103) * (.32 + .68 * spread) * fade;
  return { x: Math.cos(angle) * reach, z: Math.sin(angle) * reach, size, elongation: drop ? 1.45 : 1.22 };
}
