/**
 * chunk-data.js
 * 역할: 청크 하나의 블록 데이터(숫자 배열)와 블록 종류 ↔ 번호 변환.
 * PERF: 블록마다 "x,y,z" 문자열 키를 만들어 Map 에 넣으면 생성·조회가 느리고 메모리도 많이 쓴다.
 *       청크 크기가 고정이므로 1바이트 배열 하나에 [y][z][x] 순서로 담는다.
 */
import { CONFIG, BLOCK_TYPES } from './config.js';
import { blockToChunkCoord } from './coords.js';

const CHUNK_SIZE = CONFIG.CHUNK_SIZE;

// y = 0 ~ MAX_BUILD_HEIGHT 까지 담는다
export const WORLD_HEIGHT = CONFIG.MAX_BUILD_HEIGHT + 1;

// 0 은 빈칸. 블록 종류가 254 개를 넘으면 Uint16Array 로 바꿔야 한다 (255 는 chunk-mesher.js 가 쓴다)
export const EMPTY_BLOCK_ID = 0;
export const BLOCK_TYPE_BY_ID = [null, ...Object.keys(BLOCK_TYPES)];
export const BLOCK_ID_BY_TYPE = new Map(BLOCK_TYPE_BY_ID.map((blockType, id) => [blockType, id]));
export const WATER_BLOCK_ID = BLOCK_ID_BY_TYPE.get('water');
// 블록 번호 → 유체(물·용암)의 흐름 단계 (0 = 원천, 1~ = 흐르는 것). 유체가 아니면 -1
export const FLUID_LEVEL_BY_ID = new Int8Array(256).fill(-1);
// 블록 번호 → 유체 종류. 메시·빛 계산이 문자열 비교 없이 번호로 바로 읽는다
export const FLUID_KIND = { NONE: 0, WATER: 1, LAVA: 2 };
export const FLUID_KIND_BY_ID = new Uint8Array(256);
BLOCK_TYPE_BY_ID.forEach((blockType, id) => {
  if (!blockType || BLOCK_TYPES[blockType].fluidLevel === undefined) return;
  FLUID_LEVEL_BY_ID[id] = BLOCK_TYPES[blockType].fluidLevel;
  FLUID_KIND_BY_ID[id] = BLOCK_TYPES[blockType].fluidKind === 'lava' ? FLUID_KIND.LAVA : FLUID_KIND.WATER;
});

/** 유체(물·용암, 원천·흐르는 것)인가. 부딪히지 않고 조준·아이템 대상이 아니다. */
export function isFluidType(blockType) {
  return blockType !== null && blockType !== undefined && BLOCK_TYPES[blockType].fluidLevel !== undefined;
}

/** 물(원천·흐르는 물)인가. */
export function isWaterType(blockType) {
  return isFluidType(blockType) && BLOCK_TYPES[blockType].fluidKind === 'water';
}

/** 용암(원천·흐르는 용암)인가. */
export function isLavaType(blockType) {
  return isFluidType(blockType) && BLOCK_TYPES[blockType].fluidKind === 'lava';
}

/** 청크 안 좌표(0 ~ CHUNK_SIZE-1)를 배열 번호로. */
export function getLocalIndex(localX, y, localZ) {
  return (y * CHUNK_SIZE + localZ) * CHUNK_SIZE + localX;
}

export function createChunkData(chunkX, chunkZ) {
  return {
    chunkX,
    chunkZ,
    blockIds: new Uint8Array(CHUNK_SIZE * CHUNK_SIZE * WORLD_HEIGHT),
    meshes: [],
    // 메시를 만들 때 주변 청크가 덜 생겨 있었으면, 다 생긴 뒤 한 번 더 만들어 경계 면을 정리한다
    hasMissingNeighbor: false,
    // 가장 높은 블록의 y. 메시·빛 계산을 이 위로는 하지 않는다 (블록을 지워도 줄이지 않는다: 넉넉하면 틀리지는 않는다)
    maxBlockY: -1,
  };
}

function isInsideHeight(y) {
  return y >= 0 && y < WORLD_HEIGHT;
}

/** 월드 블록 좌표의 블록 종류. 높이 범위 밖이면 null. (x, z 는 이 청크 안이어야 한다) */
export function getChunkBlock(chunk, x, y, z) {
  if (!isInsideHeight(y)) return null;
  const localX = x - chunk.chunkX * CHUNK_SIZE;
  const localZ = z - chunk.chunkZ * CHUNK_SIZE;
  return BLOCK_TYPE_BY_ID[chunk.blockIds[getLocalIndex(localX, y, localZ)]];
}

/** 월드 블록 좌표에 블록을 넣는다 (null 이면 비운다). 높이 범위 밖은 무시한다. */
export function setChunkBlock(chunk, x, y, z, blockType) {
  if (!isInsideHeight(y)) return;
  const localX = x - chunk.chunkX * CHUNK_SIZE;
  const localZ = z - chunk.chunkZ * CHUNK_SIZE;
  chunk.blockIds[getLocalIndex(localX, y, localZ)] = BLOCK_ID_BY_TYPE.get(blockType);
  if (blockType !== null && y > chunk.maxBlockY) chunk.maxBlockY = y;
}

export function isInsideChunk(chunk, x, z) {
  return blockToChunkCoord(x) === chunk.chunkX && blockToChunkCoord(z) === chunk.chunkZ;
}
