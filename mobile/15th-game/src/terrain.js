/**
 * terrain.js
 * 역할: 시드 기반 자연 지형 생성 — 높이, 바이옴(들판·숲·사막·산맥), 동굴, 광석, 나무.
 * 같은 시드면 언제 다시 만들어도 같은 지형이 나와야 한다 (저장은 이 지형과의 차이만 담는다).
 */
import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { CONFIG } from './config.js';
import { state } from './state.js';
import { getBlockKey, blockToChunkCoord } from './coords.js';

/**
 * 같은 seed 면 같은 수열을 주는 난수 (mulberry32).
 * Math.random 을 쓰면 새로고침마다 지형이 달라져 저장된 변경 블록이 엉뚱한 곳에 놓인다.
 */
export function createSeededRandom(seed) {
  let seedState = seed;
  return {
    random() {
      seedState = (seedState + 0x6d2b79f5) | 0;
      let value = Math.imul(seedState ^ (seedState >>> 15), 1 | seedState);
      value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
      return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    },
  };
}

// 시드마다 다시 만드는 노이즈들 (setWorldSeed)
let terrainNoise;
let temperatureNoise;
let mountainNoise;
let caveNoiseA;
let caveNoiseB;

/**
 * 월드 시드를 바꾸고 지형 노이즈를 다시 만든다. 이미 만든 청크는 resetWorld 로 지워야 반영된다.
 * NOTE: 노이즈마다 시드를 다르게 줘야 산맥·사막 무늬가 지형 높낮이와 똑같이 겹치지 않는다
 */
export function setWorldSeed(seed) {
  state.worldSeed = seed;
  terrainNoise = new SimplexNoise(createSeededRandom(seed));
  temperatureNoise = new SimplexNoise(createSeededRandom(seed + 101));
  mountainNoise = new SimplexNoise(createSeededRandom(seed + 202));
  caveNoiseA = new SimplexNoise(createSeededRandom(seed + 303));
  caveNoiseB = new SimplexNoise(createSeededRandom(seed + 404));
}
setWorldSeed(state.worldSeed);

// ===== 바이옴 =====
/**
 * 바이옴 비중(0~1). 경계에서 갑자기 절벽이 생기지 않도록 딱 나누지 않고 섞는다.
 * @returns {{desert:number, forest:number, mountain:number}}
 */
function getBiomeWeights(x, z) {
  const scale = CONFIG.BIOME_NOISE_SCALE;
  const temperature = temperatureNoise.noise(x * scale, z * scale);
  const mountain = mountainNoise.noise(x * scale * 1.3, z * scale * 1.3);
  const { smoothstep } = THREE.MathUtils;
  return {
    desert: smoothstep(temperature, CONFIG.DESERT_THRESHOLD, CONFIG.DESERT_THRESHOLD + 0.15),
    forest: 1 - smoothstep(temperature, CONFIG.FOREST_THRESHOLD - 0.15, CONFIG.FOREST_THRESHOLD),
    mountain: smoothstep(mountain, CONFIG.MOUNTAIN_THRESHOLD, CONFIG.MOUNTAIN_THRESHOLD + 0.3),
  };
}

/** 가장 강한 바이옴 이름 (지표 블록·나무 결정용). */
export function getBiome(x, z) {
  const weights = getBiomeWeights(x, z);
  if (weights.mountain > 0.5) return 'mountain';
  if (weights.desert > 0.5) return 'desert';
  if (weights.forest > 0.5) return 'forest';
  return 'plains';
}

export function getTerrainHeight(x, z) {
  const noiseValue = terrainNoise.noise(x * CONFIG.NOISE_SCALE, z * CONFIG.NOISE_SCALE);
  const ratio = (noiseValue + 1) / 2;
  const heightRange = CONFIG.MAX_TERRAIN_HEIGHT - CONFIG.MIN_TERRAIN_HEIGHT;
  const weights = getBiomeWeights(x, z);

  let height = CONFIG.MIN_TERRAIN_HEIGHT + ratio * heightRange;
  // 사막은 물 위 낮은 언덕 정도로 눌러 평평하게
  const desertHeight = CONFIG.WATER_LEVEL + 2 + ratio * heightRange * CONFIG.DESERT_FLATNESS;
  height = THREE.MathUtils.lerp(height, desertHeight, weights.desert);
  // 산맥은 원래 높은 곳일수록 더 솟게 해 봉우리 모양을 만든다
  height += weights.mountain * CONFIG.MOUNTAIN_EXTRA_HEIGHT * (0.4 + ratio * 0.6);
  return Math.min(Math.round(height), CONFIG.MAX_BUILD_HEIGHT - 10);
}

/**
 * 자연 지형의 높이별 블록: 높은 곳 눈 / 사막·물가 모래 / 표면 잔디 / 그 아래 흙 / 깊은 곳 돌.
 */
function getNaturalBlockType(y, columnHeight, biome) {
  const surfaceY = columnHeight - 1;
  const isBeach = surfaceY <= CONFIG.WATER_LEVEL - 1 + CONFIG.BEACH_HEIGHT_ABOVE_WATER;
  const isSandy = isBeach || biome === 'desert';
  if (y === surfaceY) {
    if (surfaceY >= CONFIG.SNOW_HEIGHT) return 'snow';
    return isSandy ? 'sand' : 'grass';
  }
  if (y >= surfaceY - CONFIG.DIRT_DEPTH) return isSandy ? 'sand' : 'dirt';
  return 'stone';
}

/**
 * 두 3D 노이즈가 모두 0 근처인 곳 = 두 곡면이 만나는 선 → 길쭉한 굴이 된다.
 * PERF: 첫 노이즈가 이미 벗어나면 두 번째는 계산하지 않는다
 */
function isCaveAt(x, y, z) {
  const scale = CONFIG.CAVE_NOISE_SCALE;
  // 굴이 너무 세로로 깊게 뻗지 않도록 높이 방향은 더 촘촘히 본다
  const first = caveNoiseA.noise3d(x * scale, y * scale * 1.5, z * scale);
  if (Math.abs(first) > CONFIG.CAVE_THRESHOLD) return false;
  const second = caveNoiseB.noise3d(x * scale, y * scale * 1.5, z * scale);
  return Math.abs(second) <= CONFIG.CAVE_THRESHOLD;
}

/** (x,y,z) 마다 항상 같은 0~1 값 (광석 위치). */
function getBlockRandom(x, y, z) {
  return getColumnRandom(x + Math.imul(y, 7919), z - Math.imul(y, 104729), 3);
}

/** 돌 자리에 광석을 섞는다. 철은 깊은 곳에만. */
function getStoneOrOre(x, y, z) {
  const random = getBlockRandom(x, y, z);
  if (random < CONFIG.COAL_ORE_CHANCE) return 'coal_ore';
  const isIronDepth = y <= CONFIG.IRON_ORE_MAX_Y;
  if (isIronDepth && random < CONFIG.COAL_ORE_CHANCE + CONFIG.IRON_ORE_CHANCE) return 'iron_ore';
  return 'stone';
}

/**
 * 기둥 하나를 채운다: 땅(굴은 비움, 돌엔 광석) → 물.
 */
export function fillColumn(chunk, x, z) {
  const columnHeight = getTerrainHeight(x, z);
  const biome = getBiome(x, z);
  const caveTopY = columnHeight - 1 - CONFIG.CAVE_SURFACE_MARGIN;
  for (let y = 0; y < columnHeight; y++) {
    const isCave = y > CONFIG.UNBREAKABLE_Y && y <= caveTopY && isCaveAt(x, y, z);
    if (isCave) continue;
    let blockType = getNaturalBlockType(y, columnHeight, biome);
    if (blockType === 'stone') blockType = getStoneOrOre(x, y, z);
    chunk.blockTypeByKey.set(getBlockKey(x, y, z), blockType);
  }
  for (let y = columnHeight; y < CONFIG.WATER_LEVEL; y++) {
    chunk.blockTypeByKey.set(getBlockKey(x, y, z), 'water');
  }
}

// ===== 나무 =====
/**
 * (x, z, salt) 마다 항상 같은 0~1 값. 나무 위치가 새로고침·청크 재생성마다 바뀌지 않게 한다.
 */
function getColumnRandom(x, z, salt) {
  let hash = Math.imul(x, 374761393) + Math.imul(z, 668265263) + Math.imul(salt, 1274126177) + state.worldSeed;
  hash = Math.imul(hash ^ (hash >>> 13), 1274126177);
  hash ^= hash >>> 16;
  return (hash >>> 0) / 4294967296;
}

/** 숲은 빽빽하게, 들판은 드문드문, 사막은 없음. */
function getTreeChance(x, z) {
  const weights = getBiomeWeights(x, z);
  const greenChance = THREE.MathUtils.lerp(CONFIG.PLAINS_TREE_CHANCE, CONFIG.FOREST_TREE_CHANCE, weights.forest);
  return greenChance * (1 - weights.desert);
}

/** (x, z) 에 나무가 있으면 줄기 높이, 없으면 0. 잔디 위에만 난다. */
function getTreeTrunkHeight(x, z) {
  // PERF: 싼 난수 검사를 먼저 해서, 대부분의 기둥은 노이즈 계산 없이 넘어간다
  const random = getColumnRandom(x, z, 1);
  if (random >= CONFIG.FOREST_TREE_CHANCE) return 0;
  if (random >= getTreeChance(x, z)) return 0;
  const columnHeight = getTerrainHeight(x, z);
  if (getNaturalBlockType(columnHeight - 1, columnHeight, getBiome(x, z)) !== 'grass') return 0;
  const heightRange = CONFIG.TREE_MAX_TRUNK_HEIGHT - CONFIG.TREE_MIN_TRUNK_HEIGHT + 1;
  return CONFIG.TREE_MIN_TRUNK_HEIGHT + Math.floor(getColumnRandom(x, z, 2) * heightRange);
}

function isInsideChunk(chunk, x, z) {
  return blockToChunkCoord(x) === chunk.chunkX && blockToChunkCoord(z) === chunk.chunkZ;
}

/**
 * 잎 층 모양: 아래 두 층은 반지름 2(모서리 제외), 위 두 층은 반지름 1 (맨 위는 십자).
 */
const LEAF_LAYERS = [
  { offsetY: -1, radius: 2, isCornerCut: true },
  { offsetY: 0, radius: 2, isCornerCut: true },
  { offsetY: 1, radius: 1, isCornerCut: false },
  { offsetY: 2, radius: 1, isCornerCut: true },
];

/**
 * 나무 블록 중 이 청크 안에 들어오는 것만 넣는다.
 * NOTE: 잎은 옆 청크까지 퍼지므로 청크마다 주변 2칸 밖의 나무도 검사해야 경계에서 잘리지 않는다.
 */
function addTreeBlocks(chunk, treeX, treeZ, trunkHeight) {
  const baseY = getTerrainHeight(treeX, treeZ);
  const topY = baseY + trunkHeight - 1;

  for (const { offsetY, radius, isCornerCut } of LEAF_LAYERS) {
    for (let dx = -radius; dx <= radius; dx++) {
      for (let dz = -radius; dz <= radius; dz++) {
        const isCorner = Math.abs(dx) === radius && Math.abs(dz) === radius;
        if (isCornerCut && isCorner) continue;
        const x = treeX + dx;
        const z = treeZ + dz;
        const key = getBlockKey(x, topY + offsetY, z);
        if (isInsideChunk(chunk, x, z) && !chunk.blockTypeByKey.has(key)) chunk.blockTypeByKey.set(key, 'leaves');
      }
    }
  }
  if (!isInsideChunk(chunk, treeX, treeZ)) return;
  // 줄기는 잎을 덮어쓴다
  for (let y = baseY; y <= topY; y++) chunk.blockTypeByKey.set(getBlockKey(treeX, y, treeZ), 'log');
}

export function addChunkTrees(chunk, startX, startZ) {
  const leafReach = 2;
  for (let x = startX - leafReach; x < startX + CONFIG.CHUNK_SIZE + leafReach; x++) {
    for (let z = startZ - leafReach; z < startZ + CONFIG.CHUNK_SIZE + leafReach; z++) {
      const trunkHeight = getTreeTrunkHeight(x, z);
      if (trunkHeight > 0) addTreeBlocks(chunk, x, z, trunkHeight);
    }
  }
}
