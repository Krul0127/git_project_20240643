/**
 * lighting.js
 * 역할: 청크 메시를 만들기 직전에, 가운데 청크와 주변 8청크(48×48 기둥)를 "영역" 배열로 복사하고
 *       하늘빛·블록빛(횃불) 단계(0~15)를 계산한다. chunk-mesher.js 는 이 영역 배열을 그대로 읽는다.
 *
 * 빛 계산:
 *   1) 하늘빛: 기둥마다 위에서 아래로 내려오며 막힐 때까지 15
 *   2) 너비 우선 탐색(BFS)으로 옆·아래로 한 칸에 1씩 줄며 퍼뜨림 (블록빛도 같은 방식)
 * NOTE: 빛은 15칸 안에 꺼지므로 한 청크(16칸) 바깥의 광원은 가운데 청크에 닿지 않는다.
 *       그래서 주변 8청크만 보면 가운데 청크의 빛은 정확하다.
 *
 * 영역 배열 칸 번호 = 층 × LAYER_SIZE + z × REGION_SIZE + x
 *   층 0 은 월드 바닥 아래(막힌 칸), 층 1 이 y = 0 이다. 맨 위 층(regionTopY + 1)은 빈칸·하늘빛 15.
 *   이렇게 위아래에 한 층씩 두면 이웃 칸을 읽을 때 높이 범위 검사가 필요 없다.
 */
import { CONFIG, BLOCK_TYPES } from './config.js';
import { WORLD_HEIGHT, BLOCK_TYPE_BY_ID, FLUID_LEVEL_BY_ID, EMPTY_BLOCK_ID, getLocalIndex } from './chunk-data.js';

const CHUNK_SIZE = CONFIG.CHUNK_SIZE;
const MAX_LIGHT = CONFIG.MAX_LIGHT_LEVEL;
export const REGION_SIZE = CHUNK_SIZE * 3;
export const LAYER_SIZE = REGION_SIZE * REGION_SIZE;
const LAYER_COUNT = WORLD_HEIGHT + 2;
const CELL_COUNT = LAYER_SIZE * LAYER_COUNT;

// 월드 맨 아래(y < 0)를 나타내는 블록 번호. 메시에서는 막힌 칸, 빛은 통과하지 못한다
export const BELOW_WORLD_ID = 255;

// PERF: 한 번에 한 청크씩만 계산하므로 큰 배열을 한 번 만들어 계속 다시 쓴다
export const regionIds = new Uint8Array(CELL_COUNT);
export const skyLight = new Uint8Array(CELL_COUNT);
export const blockLight = new Uint8Array(CELL_COUNT);
// 한 칸이 밝아질 때마다 다시 들어갈 수 있어 넘칠 수 있으므로 앞뒤 번호를 돌려 쓰는 고리 큐로 쓴다
const QUEUE_SIZE = CELL_COUNT;
const lightQueue = new Int32Array(QUEUE_SIZE);

// 가장 높은 블록 위로도 몇 층 계산해야 횃불빛이 벽 위로 넘어가고 꼭대기 윗면도 밝아진다
const LIGHT_HEADROOM = 2;
// 이번 영역의 높이: y 가 이 값 이상이면 모두 빈칸
let regionTopY = 0;

// ===== 블록별 빛 성질 =====
// 빛이 지나갈 때 추가로 줄어드는 양. 255 = 빛을 막음
const LIGHT_BLOCKED = 255;
const extraLossById = new Uint8Array(256);
const emittedLightById = new Uint8Array(256);
BLOCK_TYPE_BY_ID.forEach((blockType, id) => {
  if (!blockType) return;
  const info = BLOCK_TYPES[blockType];
  emittedLightById[id] = info.lightLevel ?? 0;
  if (FLUID_LEVEL_BY_ID[id] >= 0 || blockType === 'leaves') {
    // 물속·숲 그늘은 어둑하지만 캄캄하지는 않게
    extraLossById[id] = 1;
  } else if (!info.shape) {
    extraLossById[id] = LIGHT_BLOCKED;
  }
});
extraLossById[BELOW_WORLD_ID] = LIGHT_BLOCKED;

/** 영역 좌표(0 ~ 47)와 y 로 칸 번호. */
function getCellIndex(regionX, y, regionZ) {
  return (y + 1) * LAYER_SIZE + regionZ * REGION_SIZE + regionX;
}

/** 가운데 청크 기준 좌표(-16 ~ 31)와 y(-1 ~ regionTopY)로 칸 번호. */
export function getRegionIndex(localX, y, localZ) {
  return getCellIndex(localX + CHUNK_SIZE, y, localZ + CHUNK_SIZE);
}

function forEachRegionChunk(chunk, getNeighborChunk, callback) {
  for (let offsetZ = -1; offsetZ <= 1; offsetZ++) {
    for (let offsetX = -1; offsetX <= 1; offsetX++) {
      const isCenter = offsetX === 0 && offsetZ === 0;
      callback(isCenter ? chunk : getNeighborChunk(offsetX, offsetZ), offsetX, offsetZ);
    }
  }
}

/**
 * 가운데 청크와 주변 8청크의 블록 번호를 영역 배열로 복사한다. 없는 청크 자리는 빈칸.
 * @returns {boolean} 비어 있는 옆 청크가 있었는가
 */
function copyRegionBlocks(chunk, getNeighborChunk) {
  let topY = 0;
  let hasMissingNeighbor = false;
  forEachRegionChunk(chunk, getNeighborChunk, (sourceChunk) => {
    if (sourceChunk) topY = Math.max(topY, sourceChunk.maxBlockY + 1 + LIGHT_HEADROOM);
    else hasMissingNeighbor = true;
  });
  regionTopY = Math.min(topY, WORLD_HEIGHT);

  regionIds.fill(BELOW_WORLD_ID, 0, LAYER_SIZE);
  regionIds.fill(EMPTY_BLOCK_ID, LAYER_SIZE, (regionTopY + 2) * LAYER_SIZE);
  forEachRegionChunk(chunk, getNeighborChunk, (sourceChunk, offsetX, offsetZ) => {
    if (!sourceChunk) return;
    const startX = (offsetX + 1) * CHUNK_SIZE;
    const startZ = (offsetZ + 1) * CHUNK_SIZE;
    for (let y = 0; y < regionTopY; y++) {
      for (let localZ = 0; localZ < CHUNK_SIZE; localZ++) {
        const rowStart = getCellIndex(startX, y, startZ + localZ);
        const sourceStart = getLocalIndex(0, y, localZ);
        // 한 줄(16칸)씩 통째로 복사한다
        regionIds.set(sourceChunk.blockIds.subarray(sourceStart, sourceStart + CHUNK_SIZE), rowStart);
      }
    }
  });
  return hasMissingNeighbor;
}

// ===== 하늘빛 =====
// 기둥별 "하늘빛이 15 인 가장 낮은 y"
const fullSkyBottomY = new Int32Array(LAYER_SIZE);

function fillSkyColumns() {
  skyLight.fill(0, 0, (regionTopY + 1) * LAYER_SIZE);
  // 맨 위 빈 층은 하늘 그대로
  skyLight.fill(MAX_LIGHT, (regionTopY + 1) * LAYER_SIZE, (regionTopY + 2) * LAYER_SIZE);
  for (let column = 0; column < LAYER_SIZE; column++) {
    let level = MAX_LIGHT;
    let bottomY = regionTopY;
    for (let y = regionTopY - 1; y >= 0 && level > 0; y--) {
      const index = (y + 1) * LAYER_SIZE + column;
      const extraLoss = extraLossById[regionIds[index]];
      level = extraLoss === LIGHT_BLOCKED ? 0 : Math.max(0, level - extraLoss);
      skyLight[index] = level;
      if (level === MAX_LIGHT) bottomY = y;
    }
    fullSkyBottomY[column] = bottomY;
  }
}

function getMaxNeighborSkyBottomY(regionX, regionZ, column) {
  let neighborBottomY = 0;
  if (regionX > 0) neighborBottomY = Math.max(neighborBottomY, fullSkyBottomY[column - 1]);
  if (regionX < REGION_SIZE - 1) neighborBottomY = Math.max(neighborBottomY, fullSkyBottomY[column + 1]);
  if (regionZ > 0) neighborBottomY = Math.max(neighborBottomY, fullSkyBottomY[column - REGION_SIZE]);
  if (regionZ < REGION_SIZE - 1) neighborBottomY = Math.max(neighborBottomY, fullSkyBottomY[column + REGION_SIZE]);
  return neighborBottomY;
}

/**
 * 옆으로 빛이 새어 들어갈 수 있는 칸만 BFS 시작점으로 넣는다.
 * PERF: 하늘이 그대로 보이는 칸은 대부분 옆도 하늘이라 퍼뜨릴 게 없다. 모든 칸을 넣으면 몇 배 느리다
 * @returns {number} 큐에 넣은 개수
 */
function queueSkySeeds() {
  let queueLength = 0;
  for (let regionZ = 0; regionZ < REGION_SIZE; regionZ++) {
    for (let regionX = 0; regionX < REGION_SIZE; regionX++) {
      const column = regionZ * REGION_SIZE + regionX;
      const neighborBottomY = getMaxNeighborSkyBottomY(regionX, regionZ, column);
      // 이 기둥에서 하늘빛이 15 인 칸 중, 옆 기둥은 그늘인 높이
      for (let y = fullSkyBottomY[column]; y < neighborBottomY; y++) {
        lightQueue[queueLength++] = (y + 1) * LAYER_SIZE + column;
      }
      // 물·잎 아래처럼 15 와 0 사이인 칸도 퍼뜨린다
      for (let y = fullSkyBottomY[column] - 1; y >= 0; y--) {
        const index = (y + 1) * LAYER_SIZE + column;
        if (skyLight[index] === 0) break;
        lightQueue[queueLength++] = index;
      }
    }
  }
  return queueLength;
}

// ===== 빛 퍼뜨리기 =====
function trySpread(lightLevels, neighborIndex, nextLevel, queueLength) {
  const extraLoss = extraLossById[regionIds[neighborIndex]];
  if (extraLoss === LIGHT_BLOCKED) return queueLength;
  const level = nextLevel - extraLoss;
  if (level <= lightLevels[neighborIndex]) return queueLength;
  lightLevels[neighborIndex] = level;
  lightQueue[queueLength % QUEUE_SIZE] = neighborIndex;
  return queueLength + 1;
}

/**
 * 큐에 든 칸부터 빛을 퍼뜨린다. 한 칸 갈 때마다 1(+물·잎이면 더) 줄어든다.
 * 위아래는 바닥 아래 층(막힌 칸)·맨 위 층에서 멈추므로 층 범위를 따로 검사하지 않는다.
 */
function spreadLight(lightLevels, initialQueueLength) {
  let head = 0;
  let queueLength = initialQueueLength;
  const topLayerStart = (regionTopY + 1) * LAYER_SIZE;
  while (head < queueLength) {
    const index = lightQueue[head % QUEUE_SIZE];
    head += 1;
    const nextLevel = lightLevels[index] - 1;
    if (nextLevel <= 0) continue;
    const regionZ = Math.floor((index % LAYER_SIZE) / REGION_SIZE);
    const regionX = index % REGION_SIZE;
    if (regionX > 0) queueLength = trySpread(lightLevels, index - 1, nextLevel, queueLength);
    if (regionX < REGION_SIZE - 1) queueLength = trySpread(lightLevels, index + 1, nextLevel, queueLength);
    if (regionZ > 0) queueLength = trySpread(lightLevels, index - REGION_SIZE, nextLevel, queueLength);
    if (regionZ < REGION_SIZE - 1) queueLength = trySpread(lightLevels, index + REGION_SIZE, nextLevel, queueLength);
    queueLength = trySpread(lightLevels, index - LAYER_SIZE, nextLevel, queueLength);
    if (index + LAYER_SIZE < topLayerStart) queueLength = trySpread(lightLevels, index + LAYER_SIZE, nextLevel, queueLength);
  }
}

function queueBlockLightSeeds() {
  blockLight.fill(0, 0, (regionTopY + 2) * LAYER_SIZE);
  let queueLength = 0;
  const endIndex = (regionTopY + 1) * LAYER_SIZE;
  for (let index = LAYER_SIZE; index < endIndex; index++) {
    const emitted = emittedLightById[regionIds[index]];
    if (emitted === 0) continue;
    blockLight[index] = emitted;
    lightQueue[queueLength++] = index;
  }
  return queueLength;
}

/**
 * 영역을 채우고 빛을 계산한다. 결과는 regionIds / skyLight / blockLight 를 getRegionIndex 로 읽는다.
 * @param {object} chunk - 가운데 청크
 * @param {(offsetX:number, offsetZ:number) => object|undefined} getNeighborChunk
 * @returns {{topY: number, hasMissingNeighbor: boolean}} topY: 이 y 부터 위는 모두 빈칸
 */
export function computeChunkLight(chunk, getNeighborChunk) {
  const hasMissingNeighbor = copyRegionBlocks(chunk, getNeighborChunk);
  fillSkyColumns();
  spreadLight(skyLight, queueSkySeeds());
  spreadLight(blockLight, queueBlockLightSeeds());
  return { topY: regionTopY, hasMissingNeighbor };
}
