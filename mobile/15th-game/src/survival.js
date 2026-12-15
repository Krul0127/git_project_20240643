/**
 * survival.js
 * 역할: 배고픔(시간·달리기로 줄고, 0 이면 굶주림 피해), 음식 먹기, 침대(부활 지점·밤 건너뛰기).
 * 체력 자연 회복이 배고픔을 쓰는 부분은 player.js 의 updateHealing 에 있다.
 */
import { CONFIG, ITEM_TYPES } from './config.js';
import { state } from './state.js';
import { isNightTime, applyDayNightLighting } from './scene.js';
import { getSelectedItemType, useSelectedItem } from './inventory.js';
import { damagePlayer } from './player.js';
import { isChargerNear } from './charger.js';
import { playSound } from './sound.js';
import { updateHungerBar, renderHotbar, showMessage } from './ui.js';

/** 이 아이템을 먹으면 채워지는 배고픔. 음식이 아니면 0. */
function getFoodValue(itemType) {
  return ITEM_TYPES[itemType]?.food?.hunger ?? 0;
}

export function isFoodItem(itemType) {
  return getFoodValue(itemType) > 0;
}

/**
 * 배고픔을 줄이고, 0 이면 일정 간격으로 피해를 준다 (STARVE_MIN_HEALTH 아래로는 깎지 않는다).
 */
export function updateHunger(dt) {
  state.eatCooldownSec = Math.max(0, state.eatCooldownSec - dt);
  const drainPerSecond = CONFIG.HUNGER_DRAIN_PER_SECOND + (state.isSprinting ? CONFIG.SPRINT_HUNGER_PER_SECOND : 0);
  state.hunger = Math.max(0, state.hunger - drainPerSecond * dt);
  updateHungerBar();

  if (state.hunger > 0) {
    state.starveTimerSec = 0;
    return;
  }
  state.starveTimerSec += dt;
  if (state.starveTimerSec < CONFIG.STARVE_INTERVAL_SECONDS) return;
  state.starveTimerSec = 0;
  const damage = Math.min(CONFIG.STARVE_DAMAGE, state.health - CONFIG.STARVE_MIN_HEALTH);
  // 굶주림은 몸 안에서 오는 피해라 방어구가 막지 않는다
  if (damage > 0) damagePlayer(damage, { isArmorApplied: false });
}

/** 체력을 회복할 만큼 배가 찼는가. */
export function canHealFromHunger() {
  return state.hunger >= CONFIG.HEAL_MIN_HUNGER;
}

/** 체력 회복에 배고픔을 쓴다. */
export function spendHungerForHealing(healedAmount) {
  state.hunger = Math.max(0, state.hunger - healedAmount * CONFIG.HUNGER_PER_HEALTH);
}

export function canSprintWithHunger() {
  return state.hunger > CONFIG.SPRINT_MIN_HUNGER;
}

/**
 * 손에 든 음식을 하나 먹는다. 배가 가득 찼으면 먹지 않는다.
 * @returns {boolean} 먹었으면 true
 */
export function eatSelectedFood() {
  const itemType = getSelectedItemType();
  const foodValue = getFoodValue(itemType);
  if (foodValue === 0 || state.eatCooldownSec > 0) return false;
  if (state.hunger >= CONFIG.HUNGER_MAX) {
    showMessage('배가 부릅니다');
    return false;
  }
  state.hunger = Math.min(CONFIG.HUNGER_MAX, state.hunger + foodValue);
  state.eatCooldownSec = CONFIG.EAT_COOLDOWN_SECONDS;
  useSelectedItem();
  renderHotbar();
  updateHungerBar();
  playSound('eat');
  return true;
}

function isZombieNear(blockPosition) {
  const maxDistanceSq = CONFIG.BED_ZOMBIE_CHECK_DISTANCE ** 2;
  return state.zombies.some((zombie) => {
    const dx = zombie.position.x - blockPosition.x;
    const dy = zombie.position.y - blockPosition.y;
    const dz = zombie.position.z - blockPosition.z;
    return dx * dx + dy * dy + dz * dz < maxDistanceSq;
  });
}

/**
 * 침대 우클릭: 부활 지점으로 정하고, 밤이면 아침까지 잔다 (근처에 좀비가 있으면 못 잔다).
 * @param {{x:number, y:number, z:number}} bedPosition - 침대 블록 좌표
 */
export function useBed(bedPosition) {
  state.spawnPoint = { x: bedPosition.x, y: bedPosition.y, z: bedPosition.z };
  if (!isNightTime()) {
    showMessage('부활 지점을 정했습니다 (잠은 밤에만 잘 수 있습니다)');
    return;
  }
  if (isZombieNear(bedPosition) || isChargerNear(bedPosition, CONFIG.BED_ZOMBIE_CHECK_DISTANCE)) {
    showMessage('근처에 적이 있어 잘 수 없습니다');
    return;
  }
  state.timeOfDaySec = CONFIG.DAY_CYCLE_SECONDS * CONFIG.START_TIME_RATIO;
  applyDayNightLighting();
  showMessage('잠을 자고 아침이 되었습니다');
}
