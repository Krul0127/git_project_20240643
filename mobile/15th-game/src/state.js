/**
 * state.js
 * 역할: 게임 중 바뀌는 값을 한 객체에 모은다. 재시작·저장·디버깅이 이 객체 하나만 보면 된다.
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';

export const state = {
  isPlaying: false,   // 포인터 락 상태 = 조작 가능
  isPaused: false,    // 한 번 시작한 뒤 ESC 로 멈춘 상태
  isGameOver: false,
  health: CONFIG.PLAYER_MAX_HEALTH,
  hunger: CONFIG.HUNGER_MAX,
  starveTimerSec: 0,
  eatCooldownSec: 0,
  invincibleTimerSec: 0,
  secondsSinceDamage: CONFIG.HEAL_DELAY_SECONDS,
  attackCooldownSec: 0,
  stepSoundTimerSec: 0,
  zombieSpawnTimerSec: 0,
  autosaveTimerSec: 0,
  saveFlushTimerSec: 0,     // 저장 대기 표시를 확인하는 주기 타이머
  selectedSlotIndex: 0,
  // 인벤토리 36칸 (0~8 핫바). 각 칸은 { itemType, count, durability? } 또는 빈칸 null
  inventory: new Array(CONFIG.INVENTORY_SIZE).fill(null),
  isInventoryOpen: false,
  worldSeed: CONFIG.WORLD_SEED,           // 새 월드 만들기로 바뀐다. 저장 데이터에 함께 남는다
  drops: [],                              // 바닥에 떨어진 아이템
  isLeftMouseDown: false,
  mining: { blockKey: null, progress: 0 }, // 캐는 중인 블록과 진행도(0~1)
  handSwingTimerSec: 0,
  isSprinting: false,
  lastForwardTapSec: -Infinity,            // W 두 번 누르기 판정용
  fallStartY: null,                        // 공중에 뜬 동안 가장 높았던 발 높이
  score: 0,
  timeOfDaySec: CONFIG.DAY_CYCLE_SECONDS * CONFIG.START_TIME_RATIO,
  loadedChunks: new Map(),  // "cx,cz" → 청크
  changedBlocks: new Map(), // "x,y,z" → 블록 종류 | null(파괴). 자연 지형과의 차이만 담는다
  containers: new Map(),    // "x,y,z" → 상자·화로 내용물 (containers.js)
  spawnPoint: null,         // 마지막으로 쓴 침대 블록 좌표 {x,y,z}. 없으면 원점에서 부활
  zombies: [],
  animals: [],               // 평화 동물 (animals.js). 저장하지 않는다
  animalSpawnTimerSec: 0,
  particles: [],
  pressedKeys: new Set(),   // KeyboardEvent.code
  player: {
    position: new THREE.Vector3(), // 발 가운데
    velocity: new THREE.Vector3(),
    isOnGround: false,
    isInWater: false,
    width: CONFIG.PLAYER_WIDTH,
    height: CONFIG.PLAYER_HEIGHT,
  },
  settings: {
    mouseSensitivity: CONFIG.MOUSE_SENSITIVITY,
    renderDistance: CONFIG.RENDER_DISTANCE,
    volume: CONFIG.DEFAULT_VOLUME,
  },
};

/**
 * 한 판의 진행 값(체력·배고픔·점수·인벤토리 등)을 처음으로 되돌린다. 월드 블록과 설정은 유지한다.
 * @param {{isRespawn?: boolean}} options - 죽은 뒤 부활이면 시간은 그대로 흐르게 둔다
 */
export function resetRunState({ isRespawn = false } = {}) {
  state.isGameOver = false;
  state.health = CONFIG.PLAYER_MAX_HEALTH;
  state.hunger = CONFIG.HUNGER_MAX;
  state.starveTimerSec = 0;
  state.eatCooldownSec = 0;
  state.invincibleTimerSec = 0;
  state.secondsSinceDamage = CONFIG.HEAL_DELAY_SECONDS;
  state.attackCooldownSec = 0;
  state.zombieSpawnTimerSec = 0;
  state.score = 0;
  if (!isRespawn) state.timeOfDaySec = CONFIG.DAY_CYCLE_SECONDS * CONFIG.START_TIME_RATIO;
  state.player.velocity.set(0, 0, 0);
  state.inventory.fill(null);
  state.mining.blockKey = null;
  state.mining.progress = 0;
  state.isSprinting = false;
  state.fallStartY = null;
}
