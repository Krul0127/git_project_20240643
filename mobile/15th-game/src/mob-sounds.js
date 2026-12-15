/**
 * mob-sounds.js
 * 역할: 몹 대기음. 좀비(으르렁)·양(울음)·돌진꾼(숨소리)이 저마다 무작위 간격으로 소리를 내고,
 *       MOB_SOUND_DISTANCE 안의 몹만 거리에 비례해 작게 들린다. 전역 쿨타임으로 소리가 한꺼번에 겹치지 않는다.
 * NOTE: updateGame 안에서만 부르므로 ESC 일시정지 중에는 대기음이 나지 않는다.
 */
import { CONFIG } from './config.js';
import { state } from './state.js';
import { playSound } from './sound.js';

// 몹 목록과 그 몹이 내는 소리
const MOB_GROUPS = [
  { getMobs: () => state.zombies, soundName: 'zombieGroan' },
  { getMobs: () => state.animals, soundName: 'sheepBleat' },
  { getMobs: () => state.chargers, soundName: 'chargerBreath' },
];

let globalCooldownSec = 0;

function getRandomInterval() {
  const { MOB_SOUND_MIN_SECONDS: min, MOB_SOUND_MAX_SECONDS: max } = CONFIG;
  return min + Math.random() * (max - min);
}

/**
 * 몹 하나의 차례: 타이머가 다 되면 다음 간격을 정하고, 들리는 거리면서 쿨타임이 아니면 소리를 낸다.
 * 쿨타임에 걸린 소리는 미루지 않고 건너뛴다 (밀린 소리가 한꺼번에 터지지 않게)
 */
function updateMobSound(mob, soundName, dt) {
  // 처음 보는 몹은 간격을 무작위로 시작해, 함께 생긴 몹들이 동시에 울지 않게 한다
  if (mob.ambientSoundTimerSec === undefined) mob.ambientSoundTimerSec = getRandomInterval();
  mob.ambientSoundTimerSec -= dt;
  if (mob.ambientSoundTimerSec > 0) return;
  mob.ambientSoundTimerSec = getRandomInterval();

  const distance = mob.position.distanceTo(state.player.position);
  if (distance > CONFIG.MOB_SOUND_DISTANCE || globalCooldownSec > 0) return;
  playSound(soundName, { volumeScale: 1 - distance / CONFIG.MOB_SOUND_DISTANCE });
  globalCooldownSec = CONFIG.MOB_SOUND_GLOBAL_COOLDOWN_SECONDS;
}

export function updateMobSounds(dt) {
  globalCooldownSec = Math.max(0, globalCooldownSec - dt);
  for (const { getMobs, soundName } of MOB_GROUPS) {
    for (const mob of getMobs()) updateMobSound(mob, soundName, dt);
  }
}

/** 월드 초기화·부활 때 쿨타임을 비운다 (몹별 타이머는 몹과 함께 사라진다). */
export function resetMobSounds() {
  globalCooldownSec = 0;
}
