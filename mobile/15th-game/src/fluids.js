/**
 * fluids.js
 * 역할: 물·용암 흐름과 물-용암 반응. 원천 옆 빈칸으로 흐르는 블록이 번지고, 원천이 없어지면 물러난다.
 *       - 아래가 비어 있으면 먼저 아래로 떨어진다 (떨어진 것은 다시 단계 1부터 퍼진다)
 *       - 옆으로는 단단한 바닥 위에서만, 한 칸 갈 때마다 단계가 1씩 올라 최대 단계에서 멈춘다
 *       - 용암은 물보다 짧게(최대 3칸), 느리게(LAVA_TICK_SECONDS) 흐른다
 *       - 용암 칸이 물과 맞닿으면 굳는다: 원천 → 흑요석, 흐르는 용암 → 조약돌.
 *         물이 흘러와 닿든 용암이 흘러와 닿든 "맞닿은 용암 칸" 을 검사하므로 양쪽 방향 모두 반응한다
 * NOTE: 바뀐 칸 둘레만 다시 계산한다 (지형 생성 때 만든 물·용암은 근처가 바뀌기 전까지 그대로)
 */
import { CONFIG, BLOCK_TYPES, MAX_FLOW_LEVEL, MAX_LAVA_FLOW_LEVEL } from './config.js';
import { isFluidType, isLavaType, isWaterType } from './chunk-data.js';
import { getBlockType, getBlockKey, isSolidBlock, isChunkLoadedAt, setFluidBlock } from './world.js';
import { playSound } from './sound.js';

const NO_FLUID = Infinity;
const HORIZONTAL_OFFSETS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const NEIGHBOR_OFFSETS = [[0, 1, 0], [0, -1, 0], ...HORIZONTAL_OFFSETS.map(([dx, dz]) => [dx, 0, dz])];
const ALL_OFFSETS = [[0, 0, 0], ...NEIGHBOR_OFFSETS];

/**
 * 유체 종류별 흐름 규칙과 대기 칸. 종류마다 따로 세는 이유: 흐르는 간격이 달라
 * 물이 계산될 때 용암 칸까지 한꺼번에 퍼지면 용암이 물만큼 빨라진다.
 */
const FLUID_RULES = {
  water: { sourceType: 'water', flowPrefix: 'water_flow_', maxLevel: MAX_FLOW_LEVEL, tickSeconds: CONFIG.FLUID_TICK_SECONDS },
  lava: { sourceType: 'lava', flowPrefix: 'lava_flow_', maxLevel: MAX_LAVA_FLOW_LEVEL, tickSeconds: CONFIG.LAVA_TICK_SECONDS },
};
for (const rule of Object.values(FLUID_RULES)) {
  // 다음 흐름 차례에 다시 계산할 칸. key "x,y,z" → 좌표 (같은 칸이 여러 번 들어가지 않게 Map)
  rule.pendingCells = new Map();
  rule.tickTimerSec = 0;
}
const fluidKinds = Object.keys(FLUID_RULES);

// 물-용암 반응을 검사할 칸. 흐름 차례를 기다리지 않고 다음 프레임에 바로 굳힌다 (용암이 물속으로 번지지 않게)
let pendingReactionCells = new Map();

function getFlowType(rule, level) {
  return level === 0 ? rule.sourceType : `${rule.flowPrefix}${level}`;
}

function isKindType(blockType, kind) {
  return isFluidType(blockType) && BLOCK_TYPES[blockType].fluidKind === kind;
}

/** 칸의 이 종류 유체 단계. 이 종류가 아니면 NO_FLUID. */
function getFluidLevel(x, y, z, kind) {
  const blockType = getBlockType(x, y, z);
  return isKindType(blockType, kind) ? BLOCK_TYPES[blockType].fluidLevel : NO_FLUID;
}

/**
 * 블록이 바뀐 칸과 그 둘레 6칸을 다음 흐름 차례·반응 검사에 다시 계산하게 한다.
 * world.js 의 블록 쓰기가 부른다.
 */
export function queueFluidUpdateAround(position) {
  for (const [dx, dy, dz] of ALL_OFFSETS) {
    const cell = { x: position.x + dx, y: position.y + dy, z: position.z + dz };
    const key = getBlockKey(cell.x, cell.y, cell.z);
    for (const kind of fluidKinds) FLUID_RULES[kind].pendingCells.set(key, cell);
    pendingReactionCells.set(key, cell);
  }
}

/**
 * 이 칸에 있어야 할 흐르는 단계. 없어야 하면 NO_FLUID.
 * 위에 같은 유체가 있으면 떨어지는 것(단계 1), 아니면 단단한 바닥 위 옆 칸 중 가장 낮은 단계 + 1.
 */
function getExpectedFlowLevel(x, y, z, kind) {
  if (getFluidLevel(x, y + 1, z, kind) !== NO_FLUID) return 1;
  let bestLevel = NO_FLUID;
  for (const [dx, dz] of HORIZONTAL_OFFSETS) {
    const neighborLevel = getFluidLevel(x + dx, y, z + dz, kind);
    // 옆 유체가 공중에 떠 있으면 옆으로 번지지 않고 아래로만 떨어진다
    if (neighborLevel === NO_FLUID || !isSolidBlock(x + dx, y - 1, z + dz)) continue;
    bestLevel = Math.min(bestLevel, neighborLevel + 1);
  }
  return bestLevel <= FLUID_RULES[kind].maxLevel ? bestLevel : NO_FLUID;
}

/**
 * 한 칸을 다시 계산해 바뀌어야 하면 바꾼다. 원천·다른 블록·다른 유체가 있는 칸은 그대로 둔다.
 * @returns {boolean} 실제로 흐름을 계산했으면 true (이 종류와 상관없는 칸은 false)
 */
function updateCell(cell, kind) {
  if (cell.y < 0 || !isChunkLoadedAt(cell)) return false;
  const { x, y, z } = cell;
  const blockType = getBlockType(x, y, z);
  const isFlowingOfKind = isKindType(blockType, kind) && BLOCK_TYPES[blockType].fluidLevel > 0;
  if (blockType !== null && !isFlowingOfKind) return false;

  const expectedLevel = getExpectedFlowLevel(x, y, z, kind);
  // 빈칸이고 둘레에 이 유체도 없으면 할 일이 없는 칸
  if (blockType === null && expectedLevel === NO_FLUID) return false;
  const expectedType = expectedLevel === NO_FLUID ? null : getFlowType(FLUID_RULES[kind], expectedLevel);
  if (expectedType !== blockType) setFluidBlock(cell, expectedType);
  return true;
}

function hasWaterNeighbor(x, y, z) {
  return NEIGHBOR_OFFSETS.some(([dx, dy, dz]) => isWaterType(getBlockType(x + dx, y + dy, z + dz)));
}

/** 용암 칸이 물과 맞닿아 있으면 굳힌다: 원천 → 흑요석, 흐르는 용암 → 조약돌. */
function reactCell(cell) {
  if (cell.y < 0 || !isChunkLoadedAt(cell)) return;
  const blockType = getBlockType(cell.x, cell.y, cell.z);
  if (!isLavaType(blockType) || !hasWaterNeighbor(cell.x, cell.y, cell.z)) return;
  const isSource = BLOCK_TYPES[blockType].fluidLevel === 0;
  setFluidBlock(cell, isSource ? 'obsidian' : 'cobblestone');
  playSound('lavaHiss');
}

/**
 * 반응 검사는 매 프레임. 굳은 칸 둘레가 다시 줄에 서므로, 다음 프레임에 이어서 검사된다.
 * PERF: 한 프레임에 MAX_FLUID_UPDATES_PER_TICK 칸까지만
 */
function updateReactions() {
  const cellsThisFrame = pendingReactionCells;
  pendingReactionCells = new Map();
  let checkedCount = 0;
  for (const [key, cell] of cellsThisFrame) {
    if (checkedCount >= CONFIG.MAX_FLUID_UPDATES_PER_TICK) {
      pendingReactionCells.set(key, cell);
      continue;
    }
    reactCell(cell);
    checkedCount++;
  }
}

/**
 * 종류마다 자기 간격(tickSeconds)마다 쌓인 칸을 계산한다. 바뀐 칸의 둘레는 다음 차례로 넘어가 한 칸씩 번진다.
 * PERF: 한 차례에 MAX_FLUID_UPDATES_PER_TICK 칸까지만. 남은 칸은 다음 차례로 미룬다.
 *       이 종류 유체와 상관없는 칸(블록 쓰기마다 두 종류 줄에 다 들어감)은 세지 않는다:
 *       세면 느린 용암 줄이 상관없는 칸에 밀려 몇 초씩 흐르지 않는다
 */
function updateFlow(kind, dt) {
  const rule = FLUID_RULES[kind];
  rule.tickTimerSec += dt;
  if (rule.tickTimerSec < rule.tickSeconds) return;
  rule.tickTimerSec = 0;

  const cellsThisTick = rule.pendingCells;
  rule.pendingCells = new Map();
  let updatedCount = 0;
  for (const [key, cell] of cellsThisTick) {
    if (updatedCount >= CONFIG.MAX_FLUID_UPDATES_PER_TICK) {
      rule.pendingCells.set(key, cell);
      continue;
    }
    if (updateCell(cell, kind)) updatedCount++;
  }
}

export function updateFluids(dt) {
  updateReactions();
  for (const kind of fluidKinds) updateFlow(kind, dt);
}

/** 월드를 새로 만들 때 남은 계산을 버린다. */
export function clearFluidUpdates() {
  for (const rule of Object.values(FLUID_RULES)) rule.pendingCells.clear();
  pendingReactionCells.clear();
}
