/**
 * fluids.js
 * 역할: 물 흐름. 원천 물(water) 옆의 빈칸으로 흐르는 물이 번지고, 원천이 없어지면 물러난다.
 *       - 아래가 비어 있으면 먼저 아래로 떨어진다 (떨어진 물은 다시 단계 1부터 퍼진다)
 *       - 옆으로는 단단한 바닥 위에서만, 한 칸 갈 때마다 단계가 1씩 올라 MAX_FLOW_LEVEL 에서 멈춘다
 * NOTE: 바뀐 칸 둘레만 다시 계산한다 (지형 생성 때 만든 물은 근처가 바뀌기 전까지 그대로)
 */
import { CONFIG, BLOCK_TYPES, MAX_FLOW_LEVEL } from './config.js';
import { isFluidType } from './chunk-data.js';
import { getBlockType, getBlockKey, isSolidBlock, isChunkLoadedAt, setFluidBlock } from './world.js';

const SOURCE_TYPE = 'water';
const NO_FLUID = Infinity;
const HORIZONTAL_OFFSETS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const ALL_OFFSETS = [[0, 0, 0], [0, 1, 0], [0, -1, 0], ...HORIZONTAL_OFFSETS.map(([dx, dz]) => [dx, 0, dz])];

// 다음 흐름 차례에 다시 계산할 칸. key "x,y,z" → 좌표 (같은 칸이 여러 번 들어가지 않게 Map)
let pendingCells = new Map();
let tickTimerSec = 0;

function getFlowType(level) {
  return level === 0 ? SOURCE_TYPE : `water_flow_${level}`;
}

/** 칸의 물 단계. 물이 아니면 NO_FLUID. */
function getFluidLevel(x, y, z) {
  const blockType = getBlockType(x, y, z);
  return isFluidType(blockType) ? BLOCK_TYPES[blockType].fluidLevel : NO_FLUID;
}

/**
 * 블록이 바뀐 칸과 그 둘레 6칸을 다음 흐름 차례에 다시 계산하게 한다.
 * world.js 의 블록 쓰기가 부른다.
 */
export function queueFluidUpdateAround(position) {
  for (const [dx, dy, dz] of ALL_OFFSETS) {
    const cell = { x: position.x + dx, y: position.y + dy, z: position.z + dz };
    pendingCells.set(getBlockKey(cell.x, cell.y, cell.z), cell);
  }
}

/**
 * 이 칸에 있어야 할 흐르는 물 단계. 없어야 하면 NO_FLUID.
 * 위에 물이 있으면 떨어지는 물(단계 1), 아니면 단단한 바닥 위 옆 물 중 가장 낮은 단계 + 1.
 */
function getExpectedFlowLevel(x, y, z) {
  if (getFluidLevel(x, y + 1, z) !== NO_FLUID) return 1;
  let bestLevel = NO_FLUID;
  for (const [dx, dz] of HORIZONTAL_OFFSETS) {
    const neighborLevel = getFluidLevel(x + dx, y, z + dz);
    // 옆 물이 공중에 떠 있으면 옆으로 번지지 않고 아래로만 떨어진다
    if (neighborLevel === NO_FLUID || !isSolidBlock(x + dx, y - 1, z + dz)) continue;
    bestLevel = Math.min(bestLevel, neighborLevel + 1);
  }
  return bestLevel <= MAX_FLOW_LEVEL ? bestLevel : NO_FLUID;
}

/** 한 칸을 다시 계산해 바뀌어야 하면 바꾼다. 원천 물과 다른 블록이 있는 칸은 그대로 둔다. */
function updateCell(cell) {
  if (cell.y < 0 || !isChunkLoadedAt(cell)) return;
  const { x, y, z } = cell;
  const blockType = getBlockType(x, y, z);
  const isFlowing = isFluidType(blockType) && blockType !== SOURCE_TYPE;
  if (blockType !== null && !isFlowing) return;

  const expectedLevel = getExpectedFlowLevel(x, y, z);
  const expectedType = expectedLevel === NO_FLUID ? null : getFlowType(expectedLevel);
  if (expectedType !== blockType) setFluidBlock(cell, expectedType);
}

/**
 * FLUID_TICK_SECONDS 마다 쌓인 칸을 계산한다. 바뀐 칸의 둘레는 다음 차례로 넘어가 물이 한 칸씩 번진다.
 * PERF: 한 차례에 MAX_FLUID_UPDATES_PER_TICK 칸까지만. 남은 칸은 다음 차례로 미룬다
 */
export function updateFluids(dt) {
  tickTimerSec += dt;
  if (tickTimerSec < CONFIG.FLUID_TICK_SECONDS) return;
  tickTimerSec = 0;

  const cellsThisTick = pendingCells;
  pendingCells = new Map();
  let updatedCount = 0;
  for (const [key, cell] of cellsThisTick) {
    if (updatedCount >= CONFIG.MAX_FLUID_UPDATES_PER_TICK) {
      pendingCells.set(key, cell);
      continue;
    }
    updateCell(cell);
    updatedCount++;
  }
}

/** 월드를 새로 만들 때 남은 계산을 버린다. */
export function clearFluidUpdates() {
  pendingCells.clear();
}
