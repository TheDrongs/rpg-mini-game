import { useEffect, useState } from 'react';
import { useBattleStore } from './store/battleStore';

const ATB_MAX = 100;

const unitKey = (type, id = 'player') => (type === 'player' ? 'player' : `enemy:${id}`);

const StatusBar = ({ label, value, max, tone, showValue = true }) => (
  <div className="meter">
    <div className="meter__label">
      <span>{label}</span>
      {showValue && (
        <span>
          {value}/{max}
        </span>
      )}
    </div>
    <div className="meter__track">
      <div className={`meter__fill meter__fill--${tone}`} style={{ width: `${Math.max(0, (value / max) * 100)}%` }} />
    </div>
  </div>
);

const ActionPopup = ({ target, abilities, cooldowns, mana, onUse, onClose }) => {
  const choices = abilities.filter((ability) => ability.target === target.type);

  return (
    <div className={`action-popup action-popup--${target.type}`}>
      <div className="action-popup__head">
        <span>{target.type === 'self' ? 'Self Action' : 'Enemy Action'}</span>
        <button type="button" onClick={onClose} title="Close action menu">x</button>
      </div>
      <div className="action-popup__actions">
        {choices.map((ability) => {
          const cooldown = cooldowns[ability.id] ?? 0;
          const disabled = cooldown > 0 || mana < ability.cost;

          return (
            <button
              key={ability.id}
              className="action-choice"
              disabled={disabled}
              onClick={() => onUse(ability.id, target)}
              type="button"
              title={ability.description}
            >
              <img src={ability.icon} alt="" />
              <span>
                <strong>{ability.name}</strong>
                <small>{cooldown > 0 ? `Cooldown ${cooldown}` : ability.cost > 0 ? `${ability.cost} mana` : 'Free'}</small>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};

const DamageNumber = ({ popup }) => (
  <span className={`damage-number ${popup.critical ? 'is-critical' : ''} ${popup.missed ? 'is-miss' : ''}`}>
    {popup.critical && !popup.missed ? 'CRIT ' : ''}
    {popup.text}
  </span>
);

const Combatant = ({ unit, side, active, selectable, selected, animation, onSelect, actionPopup, damagePopups }) => {
  const sprite = animation === 'attack' && unit.attackSprite
    ? unit.attackSprite
    : animation === 'cast' && unit.castSprite
      ? unit.castSprite
      : animation === 'hit' && unit.hitSprite
        ? unit.hitSprite
        : unit.avatar;

  return (
    <article
      className={`combatant combatant--${side} ${active ? 'is-active' : ''} ${selected ? 'is-selected' : ''} ${unit.hp <= 0 ? 'is-down' : ''}`}
      data-animation={animation}
    >
      <button className="combatant__sprite-wrap" type="button" disabled={!selectable} onClick={onSelect}>
        <img className={`combatant__sprite combatant__sprite--${animation}`} src={sprite} alt="" />
        {side === 'player' && unit.weaponOrb && animation !== 'attack' && (
          <img className="combatant__weapon-orb" src={unit.weaponOrb} alt="" />
        )}
        {damagePopups.map((popup) => (
          <DamageNumber key={popup.id} popup={popup} />
        ))}
      </button>
      <button className="combatant__panel" type="button" disabled={!selectable} onClick={onSelect}>
        <strong className="combatant__name">{unit.name}</strong>
        <StatusBar label="HP" value={unit.hp} max={unit.maxHp} tone="hp" />
        <StatusBar label="Mana" value={unit.mana} max={unit.maxMana} tone="mana" />
        <StatusBar label="ATB" value={unit.atb} max={ATB_MAX} tone="atb" showValue={false} />
        <div className="effects">
          <span>Speed {unit.speed}</span>
          <span>Guard {unit.guard}</span>
          {unit.effects.map((effect) => (
            <span key={`${effect.id}-${effect.turns}`}>{effect.name} {effect.turns}</span>
          ))}
        </div>
      </button>
      {actionPopup}
    </article>
  );
};

const VictoryScene = ({ rewards, onContinue }) => (
  <main className="game-shell game-shell--battle1">
    <section className="victory-panel">
      <div className="victory-panel__title">Victory</div>
      <div className="victory-panel__rewards">
        <span>EXP Gained</span>
        <strong>{rewards.expGained}</strong>
        <span>Gold Gained</span>
        <strong>{rewards.goldGained}</strong>
      </div>
      <div className="victory-exp">
        <div className="victory-exp__head">
          <span>Lv. {rewards.afterLevel}</span>
          <span>
            {rewards.afterExp}/{rewards.expRequired} EXP
          </span>
        </div>
        <div className="victory-exp__track">
          <div className="victory-exp__before" style={{ width: `${rewards.beforePercent}%` }} />
          <div className="victory-exp__after" style={{ width: `${rewards.afterPercent}%` }} />
        </div>
        {rewards.leveledUp && <strong className="victory-exp__level">Level Up!</strong>}
      </div>
      <button className="victory-panel__continue" type="button" onClick={onContinue}>
        Continue
      </button>
    </section>
  </main>
);

const CharacterScreen = ({ player, selected, onSelect }) => (
  <section className="character-dock">
    {selected === player.id && (
      <div className="character-screen">
        <div className="character-screen__title">
          <span>{player.name}</span>
          <button className="character-screen__close" type="button" onClick={() => onSelect('closed')} title="Close character screen">
            X
          </button>
        </div>
        <div className="character-screen__body">
          <div className="character-screen__portrait">
            <img className="character-screen__sprite" src={player.portrait} alt="" />
          </div>
          <div className="character-screen__info">
            <span className="character-screen__job">Lv. {player.level} / {player.job}</span>
            <div className="character-screen__stats">
              <StatRow icon="/assets/icons/hpicon.png" label="HP" value={player.maxHp} />
              <StatRow icon="/assets/icons/agiicon.png" label="AGI" value={player.baseStats.agl} />
              <StatRow icon="/assets/icons/manaicon.png" label="Mana" value={player.maxMana} />
              <StatRow icon="/assets/icons/dexicon.png" label="DEX" value={player.baseStats.dex} />
              <StatRow icon="/assets/icons/stricon.png" label="STR" value={player.baseStats.str} />
              <StatRow icon="/assets/icons/spiicon.png" label="SPI" value={player.baseStats.spi} />
              <StatRow icon="/assets/icons/agiicon.png" label="AGI" value={player.baseStats.agl} />
              <StatRow icon="/assets/icons/luckicon.png" label="LUK" value={player.baseStats.luck} />
              <StatRow icon="/assets/icons/viticon.png" label="VIT" value={player.baseStats.vit} />
            </div>
          </div>
        </div>
      </div>
    )}
    <button className="character-party" type="button" onClick={() => onSelect(selected === 'closed' ? 'list' : 'closed')} title="Character menu">
      <span className="character-party__icon" />
    </button>
    {selected === 'list' && (
      <button className="character-party-list" type="button" onClick={() => onSelect(player.id)}>
        <img src={player.portrait} alt="" />
        <span>{player.name}</span>
      </button>
    )}
  </section>
);

const StatRow = ({ icon, label, value }) => (
  <div className="stat-row">
    <img src={icon} alt="" />
    <span>{label}</span>
    <strong>{value}</strong>
  </div>
);

const TownScene = ({ player, onPractice, onRestart }) => {
  const [selectedCharacter, setSelectedCharacter] = useState('closed');

  return (
  <main className="town-shell">
    <button className="icon-button town-shell__restart" type="button" onClick={onRestart} title="Reset battle data">
      <img src="/assets/icons/restart.svg" alt="" />
    </button>
    <button className="town-hotspot town-hotspot--inn" type="button">
      <span>Inn</span>
      <small>Rest / Save</small>
    </button>
    <button className="town-hotspot town-hotspot--shop" type="button">
      <span>Shop</span>
      <small>Items</small>
    </button>
    <button className="town-hotspot town-hotspot--training" type="button" onClick={onPractice}>
      <span>Training</span>
      <small>Practice</small>
    </button>
    <CharacterScreen player={player} selected={selectedCharacter} onSelect={setSelectedCharacter} />
  </main>
  );
};

export default function App() {
  const {
    player,
    enemies,
    abilities,
    activeTurn,
    selectedTarget,
    round,
    cooldowns,
    battleLog,
    status,
    scene,
    victoryRewards,
    animationByUnit,
    damagePopups,
    projectile,
    ready,
    loadError,
    loadBattle,
    tickAtb,
    selectTarget,
    clearTarget,
    useAbility,
    enemyAction,
    resetBattle,
    resetToTown,
    startPractice,
    continueToTown,
  } = useBattleStore();

  useEffect(() => {
    loadBattle();
  }, [loadBattle]);

  useEffect(() => {
    if (!ready || scene !== 'battle') {
      return undefined;
    }

    const timer = window.setInterval(() => {
      tickAtb();
    }, 220);

    return () => window.clearInterval(timer);
  }, [ready, scene, tickAtb]);

  useEffect(() => {
    if (!ready || scene !== 'battle' || activeTurn?.type !== 'enemy') {
      return undefined;
    }

    const timer = window.setTimeout(() => {
      enemyAction(activeTurn.id);
    }, 620);

    return () => window.clearTimeout(timer);
  }, [ready, scene, activeTurn, enemyAction]);

  if (loadError) {
    return (
      <main className="loading-shell">
        <strong>Battle data failed to load.</strong>
        <span>{loadError}</span>
      </main>
    );
  }

  if (!ready || !player) {
    return (
      <main className="loading-shell">
        <strong>Loading battle...</strong>
      </main>
    );
  }

  const playerReady = activeTurn?.type === 'player';
  const outcome = status === 'won' ? 'Victory' : status === 'lost' ? 'Defeat' : playerReady ? 'Raka Ready' : activeTurn?.type === 'enemy' ? 'Enemy Action' : 'ATB Charging';

  if (scene === 'victory' && victoryRewards) {
    return <VictoryScene rewards={victoryRewards} onContinue={continueToTown} />;
  }

  if (scene === 'town') {
    return <TownScene player={player} onPractice={startPractice} onRestart={resetToTown} />;
  }

  return (
    <main className="game-shell game-shell--battle1">
      <section className="stage" aria-label="Battle arena">
        <div className="stage__hud">
          <div>
            <span>Round {round}</span>
            <strong>{outcome}</strong>
          </div>
          <button className="icon-button" type="button" onClick={resetBattle} title="Restart battle">
            <img src="/assets/icons/restart.svg" alt="" />
          </button>
        </div>

        <div className="arena">
          {projectile && (
            <img
              className={`projectile projectile--${projectile.direction} projectile--${projectile.kind ?? 'default'}`}
              src={projectile.sprite}
              alt=""
            />
          )}
          <Combatant
            unit={player}
            side="player"
            active={playerReady}
            selectable={playerReady}
            selected={selectedTarget?.type === 'self'}
            animation={animationByUnit.player ?? 'idle'}
            onSelect={() => selectTarget({ type: 'self', id: 'player' })}
            damagePopups={damagePopups.filter((popup) => popup.target.type === 'self')}
            actionPopup={playerReady && selectedTarget?.type === 'self' ? (
              <ActionPopup
                target={selectedTarget}
                abilities={abilities}
                cooldowns={cooldowns}
                mana={player.mana}
                onUse={useAbility}
                onClose={clearTarget}
              />
            ) : null}
          />
          <div className="enemy-stack">
            {enemies.map((enemy) => (
              <Combatant
                key={enemy.id}
                unit={enemy}
                side="enemy"
                active={activeTurn?.type === 'enemy' && activeTurn.id === enemy.id}
                selectable={playerReady && enemy.hp > 0}
                selected={selectedTarget?.type === 'enemy' && selectedTarget.id === enemy.id}
                animation={animationByUnit[unitKey('enemy', enemy.id)] ?? 'idle'}
                onSelect={() => selectTarget({ type: 'enemy', id: enemy.id })}
                damagePopups={damagePopups.filter((popup) => popup.target.type === 'enemy' && popup.target.id === enemy.id)}
                actionPopup={playerReady && selectedTarget?.type === 'enemy' && selectedTarget.id === enemy.id ? (
                  <ActionPopup
                   target={selectedTarget}
                    abilities={abilities}
                    cooldowns={cooldowns}
                    mana={player.mana}
                    onUse={useAbility}
                    onClose={clearTarget}
                  />
                ) : null}
              />
            ))}
          </div>
        </div>
      </section>

      <section className="chat-log" aria-label="Battle chat log">
        <div className="chat-log__speaker">Battle Log</div>
        <ol>
          {battleLog.slice(0, 4).map((entry, index) => (
            <li key={`${entry}-${index}`}>{entry}</li>
          ))}
        </ol>
      </section>
    </main>
  );
}
