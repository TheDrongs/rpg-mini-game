export const BASE_ATB_GAIN = 16.5;
export const MAX_BASE_STAT = 255;

export const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const normalizeBaseStats = (baseStats) => ({
  str: clamp(baseStats.str ?? 0, 0, MAX_BASE_STAT),
  vit: clamp(baseStats.vit ?? 0, 0, MAX_BASE_STAT),
  agl: clamp(baseStats.agl ?? 0, 0, MAX_BASE_STAT),
  dex: clamp(baseStats.dex ?? 0, 0, MAX_BASE_STAT),
  spi: clamp(baseStats.spi ?? 0, 0, MAX_BASE_STAT),
  luck: clamp(baseStats.luck ?? 0, 0, MAX_BASE_STAT),
});

export const derivePlayerStats = (baseStats) => {
  const stats = normalizeBaseStats(baseStats);
  const physicalPower = stats.str + stats.dex * 0.25;
  const atbSpeedMultiplier = clamp(1 + (stats.agl / MAX_BASE_STAT) * 0.5, 1, 1.5);

  return {
    baseStats: stats,
    physicalPower,
    damageMin: Math.floor(3 + physicalPower * 0.9),
    damageMax: Math.floor(7 + physicalPower * 1.35),
    maxHp: 80 + stats.vit * 5,
    defense: Math.floor(stats.vit * 0.25),
    maxMana: 20 + stats.spi * 5,
    atbSpeedMultiplier,
    atbSpeedPercent: clamp(100 + (stats.agl / MAX_BASE_STAT) * 50, 100, 150),
    atbGain: BASE_ATB_GAIN * atbSpeedMultiplier,
    evasion: clamp((stats.agl / MAX_BASE_STAT) * 35, 0, 35),
    accuracy: clamp(85 + (stats.dex / MAX_BASE_STAT) * 12, 70, 97),
    critChance: clamp(5 + (stats.luck / MAX_BASE_STAT) * 35, 5, 40),
    critDamage: clamp(150 + Math.floor(stats.luck / 5) * 2, 150, 250),
  };
};

export const buildPlayer = (template) => {
  const derived = derivePlayerStats(template.baseStats);

  return {
    ...template,
    ...derived,
    hp: Math.min(template.hp ?? derived.maxHp, derived.maxHp),
    mana: Math.min(template.mana ?? derived.maxMana, derived.maxMana),
  };
};
