import { Router } from 'express';
import { abilities, enemyRoster, playerTemplate } from '../data/combatants.js';
import { buildPlayer } from '../domain/statFormulas.js';

const clone = (value) => JSON.parse(JSON.stringify(value));

export const battleRoutes = Router();

battleRoutes.get('/bootstrap', (_req, res) => {
  res.json({
    player: buildPlayer(clone(playerTemplate)),
    enemies: clone(enemyRoster),
    abilities: clone(abilities),
    stage: {
      id: 'stage-1',
      battleBackground: '/assets/map/battle1.png',
      victoryTownBackground: '/assets/map/town1.png',
    },
  });
});
