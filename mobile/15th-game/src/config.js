/**
 * config.js
 * 역할: 게임 전체의 조정 가능한 상수 모음. 수치는 여기서만 바꾼다.
 */

export const CONFIG = {
  // --- 화면 ---
  CAMERA_FOV_DEG: 75,
  CAMERA_NEAR: 0.1,
  CAMERA_FAR: 1000,
  FOG_START_RATIO: 0.5,        // 보이는 거리 중 안개가 시작되는 비율. 청크가 생기는 경계를 가린다
  MAX_DELTA_SEC: 0.05,         // 탭 전환 뒤 dt 가 수 초로 튀어 바닥을 뚫는 것을 막는다 (최소 20fps 로 계산)

  // --- 낮/밤 (Part 12) ---
  DAY_CYCLE_SECONDS: 180,      // 낮+밤 한 주기
  START_TIME_RATIO: 0.05,      // 0 = 해 뜰 때, 0.25 = 정오, 0.75 = 자정
  DAY_SKY_COLOR: 0x87ceeb,
  NIGHT_SKY_COLOR: 0x0b1530,
  DAY_AMBIENT_INTENSITY: 0.7,
  NIGHT_AMBIENT_INTENSITY: 0.25,
  DAY_SUN_INTENSITY: 0.9,
  NIGHT_SUN_INTENSITY: 0.15,   // 0 이면 밤에 블록 면 구분이 사라져 지형을 읽을 수 없다
  SUN_DISTANCE: 100,
  TWILIGHT_RANGE: 0.15,        // 해 높이(-1~1)가 ±이 범위일 때 낮↔밤 색이 섞인다

  // --- 지형 ---
  CHUNK_SIZE: 16,
  RENDER_DISTANCE: 3,          // 청크 단위 기본값. 일시정지 메뉴에서 바꿀 수 있다
  MIN_RENDER_DISTANCE: 1,
  MAX_RENDER_DISTANCE: 6,
  CHUNKS_CREATED_PER_FRAME: 1, // 늘리면 로딩은 빠르지만 이동 중 프레임이 끊긴다
  MAX_TERRAIN_HEIGHT: 24,
  MIN_TERRAIN_HEIGHT: 3,
  NOISE_SCALE: 0.03,
  WORLD_SEED: 12345,           // 저장 데이터는 "자연 지형과의 차이"만 담으므로 바꾸면 기존 저장이 어긋난다
  SNOW_HEIGHT: 18,
  DIRT_DEPTH: 3,
  UNBREAKABLE_Y: 0,            // 맨 바닥 층을 부수면 세상 밖으로 떨어지므로 보호한다
  MAX_BUILD_HEIGHT: 64,
  WATER_LEVEL: 8,              // 이 높이 미만의 빈칸이 물로 채워진다. 8 이면 지표의 약 11% 가 호수

  // --- 바이옴 ---
  BIOME_NOISE_SCALE: 0.008,    // 작을수록 바이옴 하나가 넓다
  DESERT_THRESHOLD: 0.35,      // 온도 노이즈가 이보다 크면 사막
  FOREST_THRESHOLD: -0.25,     // 온도 노이즈가 이보다 작으면 숲
  MOUNTAIN_THRESHOLD: 0.3,     // 산 노이즈가 이보다 크면 산맥이 솟기 시작
  MOUNTAIN_EXTRA_HEIGHT: 22,   // 산맥에서 더해지는 최대 높이
  DESERT_FLATNESS: 0.4,        // 사막의 높낮이 비율 (1 = 평소, 작을수록 평평)
  FOREST_TREE_CHANCE: 0.05,
  PLAINS_TREE_CHANCE: 0.006,

  // --- 동굴·광석 ---
  CAVE_NOISE_SCALE: 0.07,
  CAVE_THRESHOLD: 0.12,        // 두 노이즈가 모두 0 근처(±이 값)인 곳만 비워 길쭉한 굴이 된다
  CAVE_SURFACE_MARGIN: 2,      // 지표면 바로 아래 몇 칸은 비우지 않는다 (땅이 구멍투성이가 되지 않게)
  COAL_ORE_CHANCE: 0.012,
  IRON_ORE_CHANCE: 0.006,
  IRON_ORE_MAX_Y: 12,          // 철은 깊은 곳에만

  // --- 플레이어 ---
  PLAYER_EYE_HEIGHT: 1.6,
  PLAYER_HEIGHT: 1.8,          // 2칸 굴은 지나가고 1칸 굴은 못 지나간다
  PLAYER_WIDTH: 0.6,           // 1 미만이어야 1칸 통로를 지나간다
  PLAYER_SPEED: 5,
  GRAVITY: 20,
  JUMP_POWER: 8,               // 점프 높이 약 1.6칸 → 1칸 블록을 오를 수 있다
  MAX_FALL_SPEED: 20,          // 한 프레임 이동이 1칸을 넘으면 충돌 검사를 건너뛰므로 제한한다
  SPAWN_HEIGHT_ABOVE_GROUND: 3,
  REACH_DISTANCE: 5,           // 블록 조작·공격 사거리
  STEP_SOUND_INTERVAL_SECONDS: 0.4,
  SPRINT_SPEED_SCALE: 1.3,
  SPRINT_DOUBLE_TAP_SECONDS: 0.3, // W 를 이 시간 안에 두 번 누르면 달리기
  SPRINT_FOV_BONUS_DEG: 10,       // 달릴 때 시야를 넓혀 속도감을 준다
  FOV_CHANGE_PER_SECOND: 60,
  SNEAK_SPEED_SCALE: 0.3,
  SNEAK_EYE_DROP: 0.15,           // 웅크리면 눈높이가 살짝 내려간다
  SAFE_FALL_BLOCKS: 3,            // 이 높이까지는 떨어져도 다치지 않는다
  FALL_DAMAGE_PER_BLOCK: 5,       // 넘는 1칸마다 피해

  // --- 채굴·핫바 ---
  HOTBAR_SLOT_COUNT: 9,
  INVENTORY_SIZE: 36,             // 0~8 핫바, 9~35 가방
  MAX_STACK_SIZE: 64,
  TABLE_REACH_DISTANCE: 4,        // 제작대가 이 거리 안에 있어야 제작대 레시피를 쓸 수 있다

  // --- 떨어진 아이템 ---
  DROP_SIZE: 0.25,
  DROP_PICKUP_DISTANCE: 1.5,
  DROP_PICKUP_DELAY_SECONDS: 0.4, // 부수자마자 빨려 들어오면 떨어지는 모습이 안 보인다
  DROP_LIFETIME_SECONDS: 300,
  DROP_SPIN_PER_SECOND: 1.5,
  CRACK_STAGE_COUNT: 6,           // 금 가는 그림 단계 수
  HAND_SWING_SECONDS: 0.25,

  // --- 지형 장식 ---
  TREE_MIN_TRUNK_HEIGHT: 4,
  TREE_MAX_TRUNK_HEIGHT: 6,
  BEACH_HEIGHT_ABOVE_WATER: 1,    // 수면보다 이만큼 높은 곳까지 모래

  // --- 구름 ---
  CLOUD_HEIGHT: 56,
  CLOUD_CELL_SIZE: 8,
  CLOUD_GRID_RADIUS: 12,          // 플레이어 주변 몇 칸(셀)까지 구름을 그릴지
  CLOUD_COVERAGE: 0.35,           // 높을수록 구름이 많다 (0~1)
  CLOUD_SPEED: 1.5,               // 초당 이동 블록 수 (+x 방향)

  // --- 물 (Part 13) ---
  SWIM_UP_SPEED: 4,
  WATER_GRAVITY_SCALE: 0.3,
  WATER_MAX_SINK_SPEED: 2,
  WATER_OPACITY: 0.6,

  // --- 파편 ---
  PARTICLE_COUNT: 12,
  PARTICLE_SIZE: 0.15,
  PARTICLE_SPEED: 4,
  PARTICLE_LIFETIME_SECONDS: 1,

  // --- 전투 (Part 11) ---
  HAND_ATTACK_DAMAGE: 10,      // 맨손. 좀비 체력 50 → 5번. 무기 공격력은 ITEM_TYPES 의 tool.attackDamage
  ATTACK_COOLDOWN_SECONDS: 0.3, // 연타로 순식간에 처치하는 것을 막는다
  ZOMBIE_MAX_HEALTH: 50,
  ZOMBIE_KNOCKBACK: 4,         // 밀려나는 수평 속도
  ZOMBIE_KNOCKBACK_LIFT: 3,    // 살짝 떠야 바닥 마찰 없이 밀려난다
  ZOMBIE_KNOCKBACK_SECONDS: 0.3,
  ZOMBIE_FLASH_SECONDS: 0.15,

  // --- 좀비 ---
  ZOMBIE_COUNT: 5,             // 밤에 유지되는 마릿수
  ZOMBIE_DAY_COUNT: 2,         // 낮에 유지되는 마릿수 (처치해도 이 수까지만 다시 나타난다)
  ZOMBIE_DAY_SPEED_SCALE: 0.5,
  ZOMBIE_SPAWN_INTERVAL_SECONDS: 3,
  ZOMBIE_SPEED: 1.5,           // 플레이어보다 느려야 도망칠 수 있다
  ZOMBIE_HIT_DISTANCE: 0.8,
  ZOMBIE_STOP_DISTANCE_RATIO: 0.9, // 이보다 더 다가오면 카메라가 좀비 머리 속에 파묻힌다
  ZOMBIE_DAMAGE: 10,
  ZOMBIE_SPAWN_MIN_DISTANCE: 12,
  ZOMBIE_SPAWN_MAX_DISTANCE: 24,
  ZOMBIE_DESPAWN_DISTANCE: 48,

  // --- 체력 ---
  PLAYER_MAX_HEALTH: 100,
  INVINCIBLE_SECONDS: 1,       // 없으면 좀비에 닿는 순간 매 프레임 피해를 입어 즉사한다
  HEAL_DELAY_SECONDS: 5,
  HEAL_PER_SECOND: 2,

  // --- 조작·시스템 (Part 15) ---
  MOUSE_SENSITIVITY: 0.002,    // PointerLockControls 의 기본 회전량과 같은 값
  MIN_MOUSE_SENSITIVITY: 0.0005,
  MAX_MOUSE_SENSITIVITY: 0.006,
  DEFAULT_VOLUME: 0.5,
  SAVE_INTERVAL_SECONDS: 5,    // 위치·체력 자동 저장 주기
};

// PointerLockControls 내부 회전 계수. pointerSpeed = 감도 / 이 값
export const BASE_MOUSE_SENSITIVITY = 0.002;

// localStorage 키 형식: 프로젝트명:용도:버전
export const STORAGE_KEYS = {
  V1_CHANGED_BLOCKS: 'voxelWorld:changedBlocks:v1',
  V2_SAVE_DATA: 'voxelWorld:saveData:v2',
};
export const SAVE_VERSION = 2;

export const TEXTURE_FOLDER = 'assets/textures/';

/**
 * 블록 종류. 블록은 그대로 아이템이기도 하다 (핫바에 들고 설치).
 * color: 텍스처 로딩 실패 시 색이자 파편 색
 * hardnessSec: 맨손으로 캐는 시간. 맞는 도구(toolKind)면 도구 speed 로 나눈다
 * requiredTier: 이 등급 이상의 곡괭이로 캐야 drop 이 나온다 (나무 1, 돌 2, 철 3)
 * drop: 캤을 때 떨어지는 아이템 (null 이면 없음)
 */
export const BLOCK_TYPES = {
  grass: { name: '잔디', color: 0x5fa83a, top: 'grass-top.png', side: 'grass-side.png', bottom: 'dirt.png', hardnessSec: 0.9, toolKind: 'shovel', drop: 'dirt' },
  dirt: { name: '흙', color: 0x865c3a, top: 'dirt.png', side: 'dirt.png', bottom: 'dirt.png', hardnessSec: 0.75, toolKind: 'shovel', drop: 'dirt' },
  sand: { name: '모래', color: 0xdecf9f, top: 'sand.png', side: 'sand.png', bottom: 'sand.png', hardnessSec: 0.75, toolKind: 'shovel', drop: 'sand' },
  snow: { name: '눈', color: 0xf2f6fa, top: 'snow.png', side: 'snow.png', bottom: 'snow.png', hardnessSec: 0.5, toolKind: 'shovel', drop: 'snow' },
  stone: { name: '돌', color: 0x87878c, top: 'stone.png', side: 'stone.png', bottom: 'stone.png', hardnessSec: 7.5, toolKind: 'pickaxe', requiredTier: 1, drop: 'stone' },
  coal_ore: { name: '석탄 광석', color: 0x4a4a4e, top: 'coal-ore.png', side: 'coal-ore.png', bottom: 'coal-ore.png', hardnessSec: 12, toolKind: 'pickaxe', requiredTier: 1, drop: 'coal' },
  iron_ore: { name: '철 광석', color: 0x9a8a80, top: 'iron-ore.png', side: 'iron-ore.png', bottom: 'iron-ore.png', hardnessSec: 12, toolKind: 'pickaxe', requiredTier: 2, drop: 'iron_ore' },
  log: { name: '통나무', color: 0x664c2e, top: 'log-top.png', side: 'log-side.png', bottom: 'log-top.png', hardnessSec: 3, toolKind: 'axe', drop: 'log' },
  leaves: { name: '나뭇잎', color: 0x3a7d30, top: 'leaves.png', side: 'leaves.png', bottom: 'leaves.png', hardnessSec: 0.3, toolKind: 'sword', drop: null },
  wood: { name: '널빤지', color: 0xa8783f, top: 'wood.png', side: 'wood.png', bottom: 'wood.png', hardnessSec: 3, toolKind: 'axe', drop: 'wood' },
  crafting_table: { name: '제작대', color: 0x9a6b3c, top: 'crafting-table-top.png', side: 'crafting-table-side.png', bottom: 'wood.png', hardnessSec: 3.75, toolKind: 'axe', drop: 'crafting_table' },
  brick: { name: '벽돌', color: 0xaa4637, top: 'brick.png', side: 'brick.png', bottom: 'brick.png', hardnessSec: 10, toolKind: 'pickaxe', requiredTier: 1, drop: 'brick' },
  water: { name: '물', color: 0x3a7bd5 }, // 반투명 단색. 충돌·조준·아이템 대상이 아니다
};

// 도구 재료 등급. speed: 맞는 블록을 캘 때 맨손 대비 몇 배 빠른지
const TOOL_MATERIALS = {
  wooden: { name: '나무', tier: 1, speed: 4, durability: 60, damageBonus: 0, ingredient: 'wood', color: 0xa8783f },
  stone: { name: '돌', tier: 2, speed: 6, durability: 130, damageBonus: 3, ingredient: 'stone', color: 0x87878c },
  iron: { name: '철', tier: 3, speed: 8, durability: 250, damageBonus: 6, ingredient: 'iron_ingot', color: 0xd7d7de },
};

// 도구 모양별 이름·기본 공격력·재료 개수
const TOOL_KINDS = {
  pickaxe: { name: '곡괭이', baseDamage: 12, materialCount: 3, stickCount: 2 },
  axe: { name: '도끼', baseDamage: 15, materialCount: 3, stickCount: 2 },
  shovel: { name: '삽', baseDamage: 11, materialCount: 1, stickCount: 2 },
  sword: { name: '검', baseDamage: 20, materialCount: 2, stickCount: 1 },
};

/**
 * 블록이 아닌 아이템 (재료·도구). icon 은 assets/textures 안의 투명 배경 그림.
 * tool: { kind, tier, speed, durability, attackDamage }
 */
export const ITEM_TYPES = {
  stick: { name: '막대기', icon: 'stick.png', color: 0x78552f, maxStack: 64 },
  coal: { name: '석탄', icon: 'coal.png', color: 0x28282c, maxStack: 64 },
  iron_ingot: { name: '철 주괴', icon: 'iron-ingot.png', color: 0xd7d7de, maxStack: 64 },
};
for (const [materialKey, material] of Object.entries(TOOL_MATERIALS)) {
  for (const [kindKey, kind] of Object.entries(TOOL_KINDS)) {
    ITEM_TYPES[`${materialKey}_${kindKey}`] = {
      name: `${material.name} ${kind.name}`,
      icon: `${materialKey}-${kindKey}.png`,
      color: material.color,
      maxStack: 1,
      tool: {
        kind: kindKey,
        tier: material.tier,
        speed: material.speed,
        durability: material.durability,
        attackDamage: kind.baseDamage + material.damageBonus,
      },
    };
  }
}

/**
 * 제작법. 모양(배치) 없이 재료 개수만 맞으면 만든다.
 * needsTable: true 면 제작대 근처에서만 가능하다.
 * NOTE: 철 주괴는 화로가 없어 제작대에서 철 광석 + 석탄으로 바로 만든다 (단순화).
 */
export const RECIPES = [
  { result: 'wood', count: 4, ingredients: { log: 1 }, needsTable: false },
  { result: 'stick', count: 4, ingredients: { wood: 2 }, needsTable: false },
  { result: 'crafting_table', count: 1, ingredients: { wood: 4 }, needsTable: false },
  { result: 'iron_ingot', count: 1, ingredients: { iron_ore: 1, coal: 1 }, needsTable: true },
  { result: 'brick', count: 2, ingredients: { dirt: 2, sand: 2 }, needsTable: true },
];
for (const [materialKey, material] of Object.entries(TOOL_MATERIALS)) {
  for (const [kindKey, kind] of Object.entries(TOOL_KINDS)) {
    RECIPES.push({
      result: `${materialKey}_${kindKey}`,
      count: 1,
      ingredients: { [material.ingredient]: kind.materialCount, stick: kind.stickCount },
      needsTable: true,
    });
  }
}

// 핫바 칸 번호 키 (1~9)
export const INVENTORY_KEY_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'];

export const MOUSE_BUTTON = {
  LEFT: 0,
  RIGHT: 2,
};
