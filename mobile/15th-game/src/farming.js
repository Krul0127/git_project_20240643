/**
 * farming.js
 * 역할: 농사 — 경작지 수분(물 가까이면 젖음), 밀 성장(wheat_0 → wheat_3), 받침을 잃은 풀·작물 떨어뜨리기,
 *       위가 막힌 경작지를 흙으로 되돌리기.
 * NOTE: 경작지·작물은 모두 플레이어가 만든 블록이라 state.changedBlocks 에 들어 있다.
 *       그래서 월드를 훑지 않고 변경 기록만 FARM_TICK_SECONDS 마다 훑는다 (따로 목록을 두면 저장·불러오기와 어긋날 수 있다)
 */
import { CONFIG, BLOCK_TYPES, MAX_WHEAT_STAGE } from './config.js';
import { state } from './state.js';
import { getBlockKey, parseBlockKey } from './coords.js';
import { getBlockType, isSolidBlock, isWaterBlock, isChunkLoadedAt, setBlockQueued } from './world.js';
import { spawnBlockDrops } from './drops.js';
import { spawnParticles } from './entity.js';

// 블록이 바뀐 뒤 받침·덮개를 다시 볼 칸. key "x,y,z" → 좌표
let pendingCells = new Map();
let farmTickTimerSec = 0;

export function isFarmlandType(blockType) {
  return blockType === 'farmland' || blockType === 'farmland_wet';
}

function isCropType(blockType) {
  return blockType !== null && BLOCK_TYPES[blockType].cropStage !== undefined;
}

/** 이 풀·작물이 아래 블록 위에 서 있을 수 있는가. 잡초는 잔디·흙·경작지, 밀은 경작지 위에만. */
function canStandOn(plantType, belowType) {
  if (isCropType(plantType)) return isFarmlandType(belowType);
  return belowType === 'grass' || belowType === 'dirt' || isFarmlandType(belowType);
}

/**
 * 블록이 바뀐 칸과 위·아래 칸을 다음 프레임에 검사한다 (world.js 의 블록 쓰기가 부른다).
 * 위 칸: 받침을 잃은 풀·작물 / 바뀐 칸: 받침 없는 곳에 생긴 풀 / 아래 칸: 위가 단단한 블록으로 막힌 경작지
 */
export function queueFarmCheckAround(position) {
  for (const offsetY of [-1, 0, 1]) {
    const cell = { x: position.x, y: position.y + offsetY, z: position.z };
    pendingCells.set(getBlockKey(cell.x, cell.y, cell.z), cell);
  }
}

/** 받침이 없는 풀·작물은 부서져 떨어지고, 위가 단단한 블록으로 막힌 경작지는 흙이 된다. */
function checkCell(cell) {
  if (cell.y < 0 || !isChunkLoadedAt(cell)) return;
  const { x, y, z } = cell;
  const blockType = getBlockType(x, y, z);
  if (blockType === null) return;
  if (BLOCK_TYPES[blockType].shape === 'cross' && !canStandOn(blockType, getBlockType(x, y - 1, z))) {
    setBlockQueued(cell, null);
    spawnParticles(cell, BLOCK_TYPES[blockType].color);
    spawnBlockDrops(blockType, cell);
    return;
  }
  if (isFarmlandType(blockType) && isSolidBlock(x, y + 1, z)) setBlockQueued(cell, 'dirt');
}

/** 경작지와 같은 높이·한 칸 위에서 가로·세로 FARMLAND_WATER_RADIUS 안에 물이 있는가. */
function hasWaterNearby(x, y, z) {
  const radius = CONFIG.FARMLAND_WATER_RADIUS;
  for (let dy = 0; dy <= 1; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        if (isWaterBlock(x + dx, y + dy, z + dz)) return true;
      }
    }
  }
  return false;
}

/** 경작지 하나: 물이 있으면 젖고, 없으면 마른다. 마르고 작물도 없으면 확률로 흙이 된다. */
function getNextFarmlandType(position, blockType) {
  const { x, y, z } = position;
  if (hasWaterNearby(x, y, z)) return 'farmland_wet';
  const hasCrop = isCropType(getBlockType(x, y + 1, z));
  if (!hasCrop && Math.random() < CONFIG.FARMLAND_REVERT_CHANCE) return 'dirt';
  return blockType === 'farmland_wet' ? 'farmland' : blockType;
}

/** 작물 하나: 젖은 경작지 위에서만 확률로 한 단계 자란다. */
function getNextCropType(position, blockType) {
  const stage = BLOCK_TYPES[blockType].cropStage;
  if (stage >= MAX_WHEAT_STAGE) return blockType;
  if (getBlockType(position.x, position.y - 1, position.z) !== 'farmland_wet') return blockType;
  return Math.random() < CONFIG.WHEAT_GROWTH_CHANCE ? `wheat_${stage + 1}` : blockType;
}

/**
 * 불러온 청크 안의 경작지·작물을 한 번씩 갱신한다.
 * NOTE: 바꿀 것을 먼저 모은 뒤 쓴다. 훑는 도중에 쓰면 같은 차례에 젖음 → 성장이 이어져 한 번에 두 단계 바뀐다
 */
function tickFarms() {
  const changes = [];
  for (const [key, blockType] of state.changedBlocks) {
    const isFarmland = isFarmlandType(blockType);
    if (!isFarmland && !isCropType(blockType)) continue;
    const position = parseBlockKey(key);
    if (!isChunkLoadedAt(position)) continue;
    const nextType = isFarmland ? getNextFarmlandType(position, blockType) : getNextCropType(position, blockType);
    if (nextType !== blockType) changes.push({ position, nextType });
  }
  for (const { position, nextType } of changes) setBlockQueued(position, nextType);
}

export function updateFarming(dt) {
  const cellsThisFrame = pendingCells;
  pendingCells = new Map();
  for (const cell of cellsThisFrame.values()) checkCell(cell);

  farmTickTimerSec += dt;
  if (farmTickTimerSec < CONFIG.FARM_TICK_SECONDS) return;
  farmTickTimerSec = 0;
  tickFarms();
}

/** 월드를 새로 만들 때 남은 검사를 버린다. */
export function clearFarming() {
  pendingCells.clear();
  farmTickTimerSec = 0;
}
