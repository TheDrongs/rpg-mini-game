import { create } from 'zustand';

const ATB_MAX = 100;

const clone = (value) => JSON.parse(JSON.stringify(value));

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const roll = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;

const unitKey = (unitType, id = 'player') => (unitType === 'player' ? 'player' : `enemy:${id}`);

const makeDamagePopup = (target, result) => ({
  id: `${target.type}-${target.id}-${Date.now()}-${Math.random()}`,
  target,
  text: result.hit ? String(result.damage) : 'MISS',
  critical: result.critical,
  missed: !result.hit,
});

const getDefense = (unit) => (unit.defense ?? unit.guard ?? 0) + (unit.temporaryDefense ?? 0);

const getCombatProfile = (unit) => ({
  damageMin: unit.damageMin ?? 1,
  damageMax: unit.damageMax ?? 3,
  defense: getDefense(unit),
  accuracy: unit.accuracy ?? 85,
  evasion: unit.evasion ?? 0,
  critChance: unit.critChance ?? 5,
  critDamage: unit.critDamage ?? 150,
});

const resolveAttack = (attacker, target, override = {}) => {
  const attackerProfile = { ...getCombatProfile(attacker), ...override };
  const targetProfile = getCombatProfile(target);
  const hitChance = clamp(attackerProfile.accuracy - targetProfile.evasion, 55, 98);

  if (Math.random() * 100 > hitChance) {
    return {
      unit: target,
      hit: false,
      critical: false,
      damage: 0,
    };
  }

  const baseDamage = roll(attackerProfile.damageMin, attackerProfile.damageMax);
  const damageAfterDefense = Math.max(1, baseDamage - targetProfile.defense);
  const critical = Math.random() * 100 <= attackerProfile.critChance;
  const finalDamage = critical
    ? Math.floor(damageAfterDefense * (attackerProfile.critDamage / 100))
    : damageAfterDefense;

  return {
    unit: {
      ...target,
      hp: Math.max(0, target.hp - finalDamage),
    },
    hit: true,
    critical,
    damage: finalDamage,
  };
};

const tickEffects = (unit) => {
  let next = { ...unit, effects: [] };
  const entries = [];

  unit.effects.forEach((effect) => {
    if (effect.id === 'bleed') {
      next = { ...next, hp: Math.max(0, next.hp - effect.power) };
      entries.push(`${unit.name} bleeds for ${effect.power}.`);
    }

    if (effect.id === 'guarded') {
      if (effect.turns <= 1) {
        next = {
          ...next,
          temporaryDefense: Math.max(0, (next.temporaryDefense ?? 0) - effect.power),
        };
      }
    }

    if (effect.turns > 1) {
      next.effects.push({ ...effect, turns: effect.turns - 1 });
    }
  });

  return { unit: next, entries };
};

const reduceCooldowns = (cooldowns) =>
  Object.fromEntries(
    Object.entries(cooldowns)
      .map(([key, value]) => [key, Math.max(0, value - 1)])
      .filter(([, value]) => value > 0),
  );

const livingEnemies = (enemies) => enemies.filter((enemy) => enemy.hp > 0);

const getAtbGain = (unit) => unit.atbGain ?? unit.speed ?? 10;

const initialState = () => ({
  abilities: [],
  battleConfig: null,
  player: null,
  enemies: [],
  activeTurn: null,
  selectedTarget: null,
  round: 1,
  cooldowns: {},
  battleLog: ['ATB gauges are charging. Select a unit when Raka is ready.'],
  status: 'fighting',
  animationByUnit: {
    player: 'idle',
  },
  damagePopups: [],
  projectile: null,
  ready: false,
  loadError: null,
});

export const useBattleStore = create((set, get) => ({
  ...initialState(),

  loadBattle: async () => {
    try {
      const response = await fetch('/api/battle/bootstrap');

      if (!response.ok) {
        throw new Error(`Battle bootstrap failed with ${response.status}`);
      }

      const config = await response.json();

      set({
        ...initialState(),
        abilities: clone(config.abilities),
        battleConfig: clone(config),
        player: clone(config.player),
        enemies: clone(config.enemies),
        ready: true,
      });
    } catch (error) {
      set({
        loadError: error instanceof Error ? error.message : 'Battle bootstrap failed',
        ready: false,
      });
    }
  },

  resetBattle: () => {
    const state = get();

    if (!state.ready || !state.battleConfig) {
      set(initialState());
      return;
    }

    set({
      ...initialState(),
      abilities: clone(state.battleConfig.abilities),
      battleConfig: clone(state.battleConfig),
      player: clone(state.battleConfig.player),
      enemies: clone(state.battleConfig.enemies),
      ready: true,
    });
  },

  clearTarget: () => set({ selectedTarget: null }),

  selectTarget: (target) => {
    const state = get();

    if (!state.player || state.status !== 'fighting' || state.activeTurn?.type !== 'player') {
      return;
    }

    if (target.type === 'enemy') {
      const enemy = state.enemies.find((item) => item.id === target.id);
      if (!enemy || enemy.hp <= 0) {
        return;
      }
    }

    set({ selectedTarget: target });
  },

  tickAtb: () => {
    const state = get();

    if (!state.player || state.status !== 'fighting' || state.activeTurn) {
      return;
    }

    const nextPlayer = state.player.hp > 0
      ? { ...state.player, atb: Math.min(ATB_MAX, state.player.atb + getAtbGain(state.player)) }
      : state.player;
    const nextEnemies = state.enemies.map((enemy) =>
      enemy.hp > 0 ? { ...enemy, atb: Math.min(ATB_MAX, enemy.atb + getAtbGain(enemy)) } : enemy,
    );

    const readyEnemy = nextEnemies.find((enemy) => enemy.hp > 0 && enemy.atb >= ATB_MAX);
    const activeTurn = nextPlayer.hp > 0 && nextPlayer.atb >= ATB_MAX
      ? { type: 'player', id: 'player' }
      : readyEnemy
        ? { type: 'enemy', id: readyEnemy.id }
        : null;

    set({
      player: nextPlayer,
      enemies: nextEnemies,
      activeTurn,
      selectedTarget: activeTurn?.type === 'player' ? state.selectedTarget : null,
    });
  },

  useAbility: (abilityId, target) => {
    const state = get();
    const ability = state.abilities.find((item) => item.id === abilityId);

    if (!state.player || !ability || state.activeTurn?.type !== 'player' || state.status !== 'fighting') {
      return;
    }

    if (ability.target !== target.type || state.cooldowns[ability.id] > 0 || state.player.mana < ability.cost) {
      return;
    }

    let player = {
      ...state.player,
      atb: 0,
      mana: Math.max(0, state.player.mana - ability.cost),
    };
    let enemies = [...state.enemies];
    const entries = [`${player.name} uses ${ability.name}.`];
    const animationByUnit = {
      ...state.animationByUnit,
      player: ability.target === 'enemy' ? 'attack' : 'idle',
    };
    let damagePopups = state.damagePopups;

    if (ability.id === 'attack' || ability.id === 'rupture') {
      const targetIndex = enemies.findIndex((enemy) => enemy.id === target.id);
      const enemy = enemies[targetIndex];

      if (!enemy || enemy.hp <= 0) {
        return;
      }

      const result = resolveAttack(player, enemy);
      let nextEnemy = result.unit;

      if (ability.id === 'attack') {
        player = { ...player, mana: Math.min(player.maxMana, player.mana + 12) };
      }

      if (ability.id === 'rupture' && result.hit) {
        nextEnemy = {
          ...nextEnemy,
          effects: [...nextEnemy.effects, { id: 'bleed', name: 'Bleed', power: 7, turns: 3 }],
        };
      }

      enemies[targetIndex] = nextEnemy;
      animationByUnit[unitKey('enemy', enemy.id)] = result.hit ? 'hit' : 'idle';
      entries.push(
        result.hit
          ? `${enemy.name} takes ${result.damage}${result.critical ? ' critical' : ''} damage.`
          : `${player.name} misses ${enemy.name}.`,
      );

      const popup = makeDamagePopup({ type: 'enemy', id: enemy.id }, result);
      setTimeout(() => {
        set((current) => ({
          damagePopups: current.damagePopups.filter((item) => item.id !== popup.id),
        }));
      }, 850);

      damagePopups = [...damagePopups, popup];
    }

    if (ability.id === 'guard') {
      player = {
        ...player,
        temporaryDefense: (player.temporaryDefense ?? 0) + 12,
        effects: [...player.effects, { id: 'guarded', name: 'Guarded', power: 12, turns: 2 }],
      };
      entries.push(`${player.name} braces for impact.`);
    }

    if (ability.id === 'second-wind') {
      player = {
        ...player,
        hp: Math.min(player.maxHp, player.hp + 24),
        mana: Math.min(player.maxMana, player.mana + 22),
      };
      entries.push(`${player.name} steadies their breathing.`);
    }

    const tickedPlayer = tickEffects(player);
    player = tickedPlayer.unit;
    entries.push(...tickedPlayer.entries);

    const victory = enemies.every((enemy) => enemy.hp <= 0);

    set({
      player,
      enemies,
      activeTurn: null,
      selectedTarget: null,
      status: victory ? 'won' : 'fighting',
      cooldowns: ability.cooldown > 0 ? { ...state.cooldowns, [ability.id]: ability.cooldown + 1 } : state.cooldowns,
      battleLog: [...entries, ...state.battleLog].slice(0, 8),
      animationByUnit,
      damagePopups,
    });

    window.setTimeout(() => {
      const current = get();
      set({
        animationByUnit: Object.fromEntries(
          Object.keys(current.animationByUnit).map((key) => [key, 'idle']),
        ),
      });
    }, 520);
  },

  enemyAction: (enemyId) => {
    const state = get();
    const enemyIndex = state.enemies.findIndex((enemy) => enemy.id === enemyId);
    const enemy = state.enemies[enemyIndex];

    if (!state.player || state.activeTurn?.type !== 'enemy' || state.activeTurn.id !== enemyId || state.status !== 'fighting' || !enemy || enemy.hp <= 0) {
      return;
    }

    let player = { ...state.player };
    const enemies = [...state.enemies];
    const entries = [];

    const enemyTick = tickEffects({ ...enemy, atb: 0 });
    let nextEnemy = enemyTick.unit;
    entries.push(...enemyTick.entries);

    const slimeThrow = nextEnemy.skills?.find((skill) => skill.id === 'slime-throw');
    const useSlimeThrow = slimeThrow && nextEnemy.mana >= slimeThrow.cost;
    const result = resolveAttack(
      nextEnemy,
      player,
      useSlimeThrow
        ? { damageMin: slimeThrow.power - 5, damageMax: slimeThrow.power + 2 }
        : {},
    );
    player = result.unit;
    nextEnemy = {
      ...nextEnemy,
      mana: useSlimeThrow
        ? Math.max(0, nextEnemy.mana - slimeThrow.cost)
        : Math.min(nextEnemy.maxMana, nextEnemy.mana + 8),
    };
    enemies[enemyIndex] = nextEnemy;

    entries.push(
      useSlimeThrow
        ? `${nextEnemy.name} casts Slime Throw.`
        : `${nextEnemy.name} attacks from the flank.`,
    );
    entries.push(
      result.hit
        ? `${player.name} takes ${result.damage}${result.critical ? ' critical' : ''} damage.`
        : `${nextEnemy.name} misses ${player.name}.`,
    );

    const lost = player.hp <= 0;
    const popup = makeDamagePopup({ type: 'self', id: 'player' }, result);
    const projectile = useSlimeThrow
      ? {
          id: `slime-throw-${Date.now()}`,
          sprite: nextEnemy.projectileSprite,
          direction: 'enemy-to-player',
        }
      : null;

    set({
      player,
      enemies,
      activeTurn: null,
      selectedTarget: null,
      status: lost ? 'lost' : 'fighting',
      round: lost ? state.round : state.round + 1,
      cooldowns: reduceCooldowns(state.cooldowns),
      battleLog: [...entries, ...state.battleLog].slice(0, 8),
      animationByUnit: {
        ...state.animationByUnit,
        [unitKey('enemy', enemy.id)]: useSlimeThrow ? 'cast' : 'attack',
        player: result.hit ? 'hit' : 'idle',
      },
      damagePopups: [...state.damagePopups, popup],
      projectile,
    });

    window.setTimeout(() => {
      set((current) => ({
        damagePopups: current.damagePopups.filter((item) => item.id !== popup.id),
        projectile: current.projectile?.id === projectile?.id ? null : current.projectile,
      }));
    }, 850);

    window.setTimeout(() => {
      const current = get();
      set({
        animationByUnit: Object.fromEntries(
          Object.keys(current.animationByUnit).map((key) => [key, 'idle']),
        ),
      });
    }, 520);
  },

  getReadyUnits: () => {
    const state = get();
    return [
      state.player.hp > 0 && state.player.atb >= ATB_MAX ? state.player : null,
      ...livingEnemies(state.enemies).filter((enemy) => enemy.atb >= ATB_MAX),
    ].filter(Boolean);
  },
}));
