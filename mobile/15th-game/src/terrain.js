/**
 * terrain.js
 * 역할: 시드 기반 자연 지형 생성 — 높이, 바이옴(들판·숲·사막·산맥), 동굴·용암 웅덩이, 자갈, 광석, 나무, 잡초, 지하 돌방.
 * 같은 시드면 언제 다시 만들어도 같은 지형이 나와야 한다 (저장은 이 지형과의 차이만 담는다).
 */
import * as THREE from 'three';
import { SimplexNoise } from 'three/addons/math/SimplexNoise.js';
import { CONFIG, BLOCK_TYPES } from './config.js';
import { state } from './state.js';
import { setChunkBlock, getChunkBlock, isInsideChunk } from './chunk-data.js';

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
let gravelNoise;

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
  gravelNoise = new SimplexNoise(createSeededRandom(seed + 505));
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

/**
 * 돌 속 자갈 덩어리. 3D 노이즈가 높은 곳만 자갈이라 군데군데 뭉친 덩어리(지층 주머니)가 된다.
 * NOTE: 동굴 천장에 걸친 자갈은 근처 블록이 바뀌기 전까지 떠 있다 (낙하 검사는 바뀐 칸 둘레만 한다)
 */
function isGravelAt(x, y, z) {
  const scale = CONFIG.GRAVEL_NOISE_SCALE;
  return gravelNoise.noise3d(x * scale, y * scale, z * scale) > CONFIG.GRAVEL_THRESHOLD;
}

/** 돌 자리에 자갈·광석을 섞는다. 철은 깊은 곳에만, 다이아몬드는 아주 깊은 곳에만. */
function getStoneOrOre(x, y, z) {
  // 맨 바닥 층은 부술 수 없는 받침이므로 자갈로 바꾸지 않는다
  if (y > CONFIG.UNBREAKABLE_Y && isGravelAt(x, y, z)) return 'gravel';
  const random = getBlockRandom(x, y, z);
  if (random < CONFIG.COAL_ORE_CHANCE) return 'coal_ore';
  const isIronDepth = y <= CONFIG.IRON_ORE_MAX_Y;
  const ironLimit = CONFIG.COAL_ORE_CHANCE + CONFIG.IRON_ORE_CHANCE;
  if (isIronDepth && random < ironLimit) return 'iron_ore';
  // NOTE: 다이아몬드는 석탄·철 구간 "뒤" 확률 구간을 쓴다. 이렇게 하면 같은 시드에서 석탄·철 자리가 바뀌지 않는다
  //       (돌 일부만 다이아몬드가 된다)
  const isDiamondDepth = y <= CONFIG.DIAMOND_ORE_MAX_Y;
  if (isDiamondDepth && random >= ironLimit && random < ironLimit + CONFIG.DIAMOND_ORE_CHANCE) return 'diamond_ore';
  return 'stone';
}

/**
 * 기둥 하나를 채운다: 땅(굴은 비움, 깊은 굴 바닥은 용암, 돌엔 자갈·광석) → 물 → 잔디 위 잡초.
 */
export function fillColumn(chunk, x, z) {
  const columnHeight = getTerrainHeight(x, z);
  const biome = getBiome(x, z);
  const caveTopY = columnHeight - 1 - CONFIG.CAVE_SURFACE_MARGIN;
  for (let y = 0; y < columnHeight; y++) {
    const isCave = y > CONFIG.UNBREAKABLE_Y && y <= caveTopY && isCaveAt(x, y, z);
    if (isCave) {
      // 깊은 굴은 LAVA_POOL_MAX_Y 높이까지 용암이 고여 바닥 웅덩이가 된다 (물이 수면 아래를 채우는 것과 같은 방식)
      if (y <= CONFIG.LAVA_POOL_MAX_Y) setChunkBlock(chunk, x, y, z, 'lava');
      continue;
    }
    let blockType = getNaturalBlockType(y, columnHeight, biome);
    if (blockType === 'stone') blockType = getStoneOrOre(x, y, z);
    setChunkBlock(chunk, x, y, z, blockType);
  }
  for (let y = columnHeight; y < CONFIG.WATER_LEVEL; y++) {
    setChunkBlock(chunk, x, y, z, 'water');
  }
  // 잔디 위(물 밖)에만 군데군데 잡초. 나무 줄기·잎이 나중에 그 자리를 덮어쓴다
  const isGrassSurface = getNaturalBlockType(columnHeight - 1, columnHeight, biome) === 'grass';
  if (isGrassSurface && columnHeight >= CONFIG.WATER_LEVEL && getColumnRandom(x, z, TALL_GRASS_SALT) < CONFIG.TALL_GRASS_CHANCE) {
    setChunkBlock(chunk, x, columnHeight, z, 'tall_grass');
  }
}

// 기둥 난수 종류 번호 (나무는 1·2 를 쓴다). 같은 번호를 쓰면 나무 자리마다 잡초도 함께 나는 식으로 겹친다
const TALL_GRASS_SALT = 3;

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
        const y = topY + offsetY;
        if (isInsideChunk(chunk, x, z) && getChunkBlock(chunk, x, y, z) === null) setChunkBlock(chunk, x, y, z, 'leaves');
      }
    }
  }
  if (!isInsideChunk(chunk, treeX, treeZ)) return;
  // 줄기는 잎을 덮어쓴다
  for (let y = baseY; y <= topY; y++) setChunkBlock(chunk, treeX, y, treeZ, 'log');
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

// ===== 지하 돌방 (Part 24) =====
// 청크 좌표로 뽑는 난수의 salt. 기둥 난수(1 나무, 2 줄기 높이, 3 광석·잡초)와 겹치지 않게 다른 값을 쓴다
const DUNGEON_SALT = { CHANCE: 11, OFFSET_X: 12, OFFSET_Z: 13, FLOOR_Y: 14, MOSS: 15 };
const DUNGEON_WALL = 1; // 안쪽을 둘러싼 벽·바닥·천장 두께

/** 단단한 블록 칸인가 (빈칸·물·용암이면 false). 동굴과 만난 곳은 벽을 세우지 않고 뚫린 채 둔다. */
function isSolidNaturalBlock(chunk, x, y, z) {
  const blockType = getChunkBlock(chunk, x, y, z);
  return blockType !== null && !BLOCK_TYPES[blockType].fluidKind;
}

/** 벽돌 한 칸: (x,y,z) 마다 항상 같은 쪽(이끼 / 그냥 조약돌)이 나와야 다시 만들어도 같은 방이 된다. */
function getDungeonWallType(x, y, z) {
  const random = getColumnRandom(x + Math.imul(y, 7919), z - Math.imul(y, 104729), DUNGEON_SALT.MOSS);
  return random < CONFIG.DUNGEON_MOSS_RATIO ? 'mossy_cobblestone' : 'cobblestone';
}

/**
 * 이 청크의 돌방 자리 { x, y, z } (벽 포함 바깥 상자의 가장 작은 꼭짓점). 없으면 null.
 * 방은 청크 안에만 들어가게 놓는다: 옆 청크를 만들 때 이 방을 몰라도 경계에서 잘리지 않는다.
 */
function getDungeonOrigin(chunkX, chunkZ) {
  if (getColumnRandom(chunkX, chunkZ, DUNGEON_SALT.CHANCE) >= CONFIG.DUNGEON_CHANCE) return null;
  const { width, height, depth } = CONFIG.DUNGEON_ROOM_SIZE;
  const outerWidth = width + DUNGEON_WALL * 2;
  const outerDepth = depth + DUNGEON_WALL * 2;
  const outerHeight = height + DUNGEON_WALL * 2;
  const pickInRange = (salt, count) => Math.floor(getColumnRandom(chunkX, chunkZ, salt) * count);
  const x = chunkX * CONFIG.CHUNK_SIZE + pickInRange(DUNGEON_SALT.OFFSET_X, CONFIG.CHUNK_SIZE - outerWidth + 1);
  const z = chunkZ * CONFIG.CHUNK_SIZE + pickInRange(DUNGEON_SALT.OFFSET_Z, CONFIG.CHUNK_SIZE - outerDepth + 1);
  const yRange = CONFIG.DUNGEON_MAX_Y - CONFIG.DUNGEON_MIN_Y - outerHeight + 2;
  const y = CONFIG.DUNGEON_MIN_Y + pickInRange(DUNGEON_SALT.FLOOR_Y, yRange);

  // 네 모서리와 가운데 기둥 모두 천장 위로 DUNGEON_MIN_COVER 칸 넘게 땅이 있어야 한다
  const ceilingY = y + outerHeight - 1;
  const checkColumns = [[0, 0], [outerWidth - 1, 0], [0, outerDepth - 1], [outerWidth - 1, outerDepth - 1],
    [Math.floor(outerWidth / 2), Math.floor(outerDepth / 2)]];
  const isCovered = checkColumns.every(([dx, dz]) => getTerrainHeight(x + dx, z + dz) - 1 - ceilingY >= CONFIG.DUNGEON_MIN_COVER);
  return isCovered ? { x, y, z } : null;
}

/**
 * 청크에 돌방을 파낸다: 안쪽은 비우고, 둘레의 단단한 칸은 조약돌·이끼 낀 조약돌로 바꾸고, 바닥 가운데에 상자.
 * 상자 내용물은 처음 열거나 부술 때 채운다 (containers.fillDungeonLoot).
 * @returns {{x:number, y:number, z:number} | null} 상자 위치
 */
export function addChunkDungeon(chunk, chunkX, chunkZ) {
  const origin = getDungeonOrigin(chunkX, chunkZ);
  if (!origin) return null;
  const { width, height, depth } = CONFIG.DUNGEON_ROOM_SIZE;
  const outer = { width: width + DUNGEON_WALL * 2, height: height + DUNGEON_WALL * 2, depth: depth + DUNGEON_WALL * 2 };

  for (let dx = 0; dx < outer.width; dx++) {
    for (let dy = 0; dy < outer.height; dy++) {
      for (let dz = 0; dz < outer.depth; dz++) {
        const x = origin.x + dx;
        const y = origin.y + dy;
        const z = origin.z + dz;
        const isShell = dx === 0 || dy === 0 || dz === 0
          || dx === outer.width - 1 || dy === outer.height - 1 || dz === outer.depth - 1;
        if (!isShell) setChunkBlock(chunk, x, y, z, null);
        else if (isSolidNaturalBlock(chunk, x, y, z)) setChunkBlock(chunk, x, y, z, getDungeonWallType(x, y, z));
      }
    }
  }

  const chest = {
    x: origin.x + Math.floor(outer.width / 2),
    y: origin.y + DUNGEON_WALL,
    z: origin.z + Math.floor(outer.depth / 2),
  };
  // 동굴과 만나 바닥이 뚫렸어도 상자 바로 아래는 반드시 채워 상자가 떠 있지 않게 한다
  setChunkBlock(chunk, chest.x, chest.y - 1, chest.z, getDungeonWallType(chest.x, chest.y - 1, chest.z));
  setChunkBlock(chunk, chest.x, chest.y, chest.z, 'chest');
  return chest;
}
