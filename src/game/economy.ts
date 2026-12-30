import type { MapDefinition } from './maps';
import type { GameMode, GrenadeType, WeaponId } from './types';
import { WEAPONS } from './weapons';

export const BOMB_ROUND_START_MONEY = 800;
export const MAX_MONEY = 16000;
export const BOMB_PLANT_TIME = 3.0;
export const BOMB_TIMER_SECONDS = 40;
export const BOMB_DEFUSE_TIME_KIT = 5.0;
export const BOMB_DEFUSE_TIME_NO_KIT = 10.0;
export const BOMB_FREEZE_TIME = 10; // 10s buy / freeze phase at the start of every 5v5 round
export const BOMB_MAX_ROUNDS = 13; // First to 13 wins (MR12 style)

export const EQUIPMENT_PRICES = {
  armor: 650,
  helmet: 1000,
  helmetUpgrade: 350,
  kit: 400,
} as const;

export const LOSS_BONUS_LADDER = [1400, 1900, 2400, 2900, 3400] as const;

export function getLossBonus(lossStreak: number): number {
  const idx = Math.max(0, Math.min(LOSS_BONUS_LADDER.length - 1, lossStreak));
  return LOSS_BONUS_LADDER[idx];
}

export function getRoundWinReward(reason: 'elim' | 'bomb' | 'defuse' | 'time'): number {
  if (reason === 'bomb' || reason === 'defuse') return 3500;
  return 3250;
}

export function getKillReward(weaponId: WeaponId): number {
  if (weaponId === 'knife') return 1500;
  if (weaponId === 'awp') return 100;
  if (weaponId === 'nova') return 900;
  const cat = WEAPONS[weaponId]?.category;
  if (cat === 'midtier') return 600;
  return 300;
}

export function getGrenadeMaxCarry(type: GrenadeType, _mode: GameMode): number {
  // Allow stacking up to 2 of any grenade type so buying 2+ always preserves them
  return type === 'flashbang' ? 2 : 2;
}

export function getBuyPrice(
  item: WeaponId | 'armor' | 'helmet' | 'kit',
  mode: GameMode,
  armor: number,
  hasHelmet: boolean,
): number {
  if (mode !== 'bomb') return 0;
  if (item === 'armor') return armor >= 100 ? 0 : EQUIPMENT_PRICES.armor;
  if (item === 'helmet') {
    if (hasHelmet && armor >= 100) return 0;
    return armor >= 60 ? EQUIPMENT_PRICES.helmetUpgrade : EQUIPMENT_PRICES.helmet;
  }
  if (item === 'kit') return EQUIPMENT_PRICES.kit;
  return WEAPONS[item]?.price ?? 0;
}

export function getBombSites(map: MapDefinition): { A: { x: number; y: number; z: number }; B: { x: number; y: number; z: number } } {
  if (map.id === 'mirage') {
    return {
      A: { x: -25, y: 0, z: -4 },
      B: { x: 25, y: 0, z: 4 },
    };
  }
  if (map.id === 'canyon') {
    return {
      A: { x: -24, y: 2.6, z: -2 },
      B: { x: 24, y: 2.6, z: 2 },
    };
  }
  if (map.id === 'citadel') {
    return {
      A: { x: -12, y: 1.4, z: 0 },
      B: { x: 12, y: 1.4, z: 0 },
    };
  }
  return {
    A: { x: -16, y: 2.8, z: -15 },
    B: { x: 16, y: 2.8, z: 15 },
  };
}

export function classifyMapZone(x: number, z: number, map: MapDefinition): string {
  const sites = getBombSites(map);
  const dA = Math.hypot(x - sites.A.x, z - sites.A.z);
  const dB = Math.hypot(x - sites.B.x, z - sites.B.z);
  if (dA < 11) return 'A';
  if (dB < 11) return 'B';
  if (Math.hypot(x, z) < 11) return 'Мид';
  if (z < -18) return 'базе CT';
  if (z > 18) return 'базе T';
  return x < 0 ? 'левом фланге' : 'правом фланге';
}

export type BotCalloutKind =
  | 'spot'
  | 'planting'
  | 'planted'
  | 'defusing'
  | 'rotate'
  | 'kill'
  | 'eco'
  | 'buy'
  | 'smoke'
  | 'flash'
  | 'molotov'
  | 'he'
  | 'roundWin'
  | 'roundLose'
  | 'carry';

const CALLOUT_TEMPLATES: Record<BotCalloutKind, string[]> = {
  spot: [
    'Вижу врага на {Z}!',
    'Контакт на {Z}, нужна помощь!',
    'Движение на {Z}, аккуратно!',
    'Один точно на {Z}!',
  ],
  planting: ['Ставлю бомбу на {Z}, прикройте!', 'Начинаю плэнт на {Z}!'],
  planted: ['Бомба установлена на {Z} — держим позиции!', 'C4 на {Z}! Не дайте обезвредить!'],
  defusing: ['Обезвреживаю C4 на {Z}, прикройте!', 'Кручу бомбу на {Z}!'],
  rotate: ['Все на {Z}, там бомба!', 'Ротация на {Z}!'],
  kill: ['Минус один на {Z}!', 'Чисто, убрал на {Z}!', 'Есть фраг на {Z}!'],
  eco: ['Эко раунд, копим на закуп', 'У нас мало денег, играем сейв'],
  buy: ['Закупился, погнали!', 'Взял {Z}, готов к раунду', 'Фулл-бай готов, кину раскидку'],
  smoke: ['Даю смок на {Z}!', 'Кидаю дым на {Z}!'],
  flash: ['Флеш на {Z}, отвернитесь!', 'Даю световую!'],
  molotov: ['Молик на {Z}, выкуриваю!', 'Жгу позицию на {Z}!'],
  he: ['Хаешка пошла на {Z}!', 'Кидаю осколочную!'],
  roundWin: ['Хороший раунд, парни!', 'Красиво отыграли!', 'Найс, так держать!'],
  roundLose: ['Ничего, в следующем заберём!', 'Берём раунд дальше, не тильтуем'],
  carry: ['Иду с бомбой на {Z}', 'Несу C4 в сторону {Z}, за мной'],
};

export function pickBotCallout(kind: BotCalloutKind, zone: string, rng: () => number = Math.random): string {
  const list = CALLOUT_TEMPLATES[kind];
  const tpl = list[Math.floor(rng() * list.length)] ?? list[0];
  return tpl.replaceAll('{Z}', zone);
}

export interface BotBuyPlan {
  weaponId: WeaponId;
  armor: number;
  hasHelmet: boolean;
  hasKit: boolean;
  grenades: GrenadeType[];
  moneyLeft: number;
  didBuy: boolean;
}

/**
 * Pure CS2-style bot buy decision during the 10-second freeze/buy time.
 * Never spends more than the bot's available balance and preserves existing surviving gear.
 */
export function chooseBotBuy(
  team: 'CT' | 'T',
  money: number,
  roundNumber: number,
  archetype: 'pusher' | 'sniper' | 'flanker',
  currentWeapon: WeaponId,
  currentArmor: number,
  currentHelmet: boolean,
  currentKit: boolean,
  currentGrenades: GrenadeType[],
  rng: () => number = Math.random,
): BotBuyPlan {
  let balance = Math.max(0, Math.floor(money));
  let weaponId = currentWeapon;
  let armor = currentArmor;
  let hasHelmet = currentHelmet;
  let hasKit = currentKit;
  const grenades = [...currentGrenades];
  let didBuy = false;

  const tryBuyWeapon = (w: WeaponId): boolean => {
    const price = WEAPONS[w]?.price ?? 0;
    if (price <= 0 || balance < price) return false;
    balance -= price;
    weaponId = w;
    didBuy = true;
    return true;
  };

  const tryBuyGrenade = (g: GrenadeType): boolean => {
    if (grenades.length >= 4) return false;
    const ownedCount = grenades.filter((x) => x === g).length;
    if (ownedCount >= 2) return false;
    const price = WEAPONS[g]?.price ?? 0;
    if (price <= 0 || balance < price) return false;
    balance -= price;
    grenades.push(g);
    didBuy = true;
    return true;
  };

  const hasPrimary = weaponId !== 'usp_s' && weaponId !== 'glock_18' && weaponId !== 'deagle' && weaponId !== 'knife';

  // Round 1: Authentic CS2 pistol round ($800)
  if (roundNumber <= 1) {
    const roll = rng();
    if (roll < 0.45 && armor < 100 && balance >= EQUIPMENT_PRICES.armor) {
      balance -= EQUIPMENT_PRICES.armor;
      armor = 100;
      didBuy = true;
    } else if (roll < 0.72 && balance >= WEAPONS.deagle.price) {
      tryBuyWeapon('deagle');
    } else {
      if (team === 'CT' && !hasKit && balance >= EQUIPMENT_PRICES.kit) {
        balance -= EQUIPMENT_PRICES.kit;
        hasKit = true;
        didBuy = true;
      }
      tryBuyGrenade('smokegrenade');
      tryBuyGrenade('flashbang');
    }
    if (balance >= WEAPONS.flashbang.price && rng() < 0.5) {
      tryBuyGrenade('flashbang');
    }
    return { weaponId, armor, hasHelmet, hasKit, grenades, moneyLeft: balance, didBuy };
  }

  // Round 2+: Full buy / Force buy / Eco
  if (!hasPrimary) {
    const rifle: WeaponId = team === 'CT' ? 'm4a4' : 'ak47';
    const riflePrice = WEAPONS[rifle].price;
    if (archetype === 'sniper' && balance >= WEAPONS.awp.price + EQUIPMENT_PRICES.armor) {
      if (balance >= WEAPONS.awp.price + EQUIPMENT_PRICES.helmet) {
        balance -= armor >= 60 ? EQUIPMENT_PRICES.helmetUpgrade : EQUIPMENT_PRICES.helmet;
        armor = 100;
        hasHelmet = true;
        didBuy = true;
      } else {
        balance -= EQUIPMENT_PRICES.armor;
        armor = 100;
        didBuy = true;
      }
      tryBuyWeapon('awp');
    } else if (balance >= riflePrice + EQUIPMENT_PRICES.helmet) {
      const aCost = hasHelmet && armor >= 100 ? 0 : armor >= 60 ? EQUIPMENT_PRICES.helmetUpgrade : EQUIPMENT_PRICES.helmet;
      if (balance >= aCost) {
        balance -= aCost;
        armor = 100;
        hasHelmet = true;
        if (aCost > 0) didBuy = true;
      }
      tryBuyWeapon(rifle);
    } else if (balance >= 2100) {
      if (armor < 100 && balance >= EQUIPMENT_PRICES.armor + 1050) {
        balance -= EQUIPMENT_PRICES.armor;
        armor = 100;
        didBuy = true;
      }
      const lightPick: WeaponId =
        team === 'CT'
          ? balance >= WEAPONS.famas.price ? 'famas' : balance >= WEAPONS.mp9.price ? 'mp9' : 'nova'
          : balance >= WEAPONS.mac_10.price && rng() < 0.7 ? 'mac_10' : 'nova';
      tryBuyWeapon(lightPick);
    } else if (balance >= WEAPONS.deagle.price + 600 && rng() < 0.5) {
      tryBuyWeapon('deagle');
    }
  } else if (!hasHelmet || armor < 100) {
    const aCost = armor >= 60 ? EQUIPMENT_PRICES.helmetUpgrade : EQUIPMENT_PRICES.helmet;
    if (balance >= aCost + 400) {
      balance -= aCost;
      armor = 100;
      hasHelmet = true;
      didBuy = true;
    } else if (armor < 60 && balance >= EQUIPMENT_PRICES.armor) {
      balance -= EQUIPMENT_PRICES.armor;
      armor = 100;
      didBuy = true;
    }
  }

  // CT Defuse kit if affordable
  if (team === 'CT' && !hasKit && balance >= EQUIPMENT_PRICES.kit + 300) {
    balance -= EQUIPMENT_PRICES.kit;
    hasKit = true;
    didBuy = true;
  }

  // Buy tactical utility like real players (smoke, flash, molotov, HE)
  if (balance >= 500) {
    const order: GrenadeType[] =
      archetype === 'flanker'
        ? ['flashbang', 'hegrenade', 'molotov', 'smokegrenade']
        : archetype === 'sniper'
          ? ['smokegrenade', 'flashbang', 'hegrenade', 'molotov']
          : ['smokegrenade', 'flashbang', 'molotov', 'hegrenade'];
    for (const g of order) {
      if (grenades.length >= 3) break;
      if (rng() < 0.8) tryBuyGrenade(g);
    }
  } else if (balance >= WEAPONS.flashbang.price && rng() < 0.45) {
    tryBuyGrenade('flashbang');
  }

  return { weaponId, armor, hasHelmet, hasKit, grenades, moneyLeft: balance, didBuy };
}

/**
 * Determines whether a 5v5 Bomb round should end by team elimination.
 * - If round already ended (roundEndTimer > 0), returns null.
 * - If all CT are eliminated, T always wins (even if C4 is planted).
 * - If all T are eliminated and C4 is NOT planted, CT wins.
 * - If all T are eliminated while C4 IS planted, returns 'defuse_needed' so CT knows to defuse.
 */
export function evaluateBombRoundWinner(
  aliveCT: number,
  aliveT: number,
  bombStatus: 'carried' | 'dropped' | 'planted' | 'exploded' | 'defused' | null,
  roundEndTimer: number,
): 'CT' | 'T' | 'defuse_needed' | null {
  if (roundEndTimer > 0) return null;
  if (aliveCT <= 0 && aliveT <= 0) {
    return bombStatus === 'planted' ? 'T' : 'CT';
  }
  if (aliveCT <= 0) return 'T';
  if (aliveT <= 0) {
    return bombStatus === 'planted' ? 'defuse_needed' : 'CT';
  }
  return null;
}

