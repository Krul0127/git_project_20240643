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
  RENDER_DISTANCE: 6,          // 청크 단위 기본값. 일시정지 메뉴에서 바꿀 수 있다
  MIN_RENDER_DISTANCE: 1,
  MAX_RENDER_DISTANCE: 12,
  CHUNK_BUILD_BUDGET_MS: 6,    // 한 프레임에 청크 생성에 쓰는 시간. 늘리면 로딩은 빠르지만 60fps(16ms)를 넘기기 쉽다
  CHUNK_UNLOAD_MARGIN: 1,      // 렌더 거리보다 이만큼 더 멀어져야 지운다
  SPAWN_LOAD_DISTANCE: 2,      // 시작·부활 때 멈추고 미리 만드는 반경 (청크)
  AO_STRENGTH: 0.45,           // 블록 모서리 그림자 세기 (0 = 없음, 1 = 구석이 검정)

  // --- 빛 (Part 18) ---
  MAX_LIGHT_LEVEL: 15,         // 빛 단계. 한 칸 퍼질 때마다 1 씩 줄어 15 칸이면 꺼진다
  MIN_BRIGHTNESS: 0.04,        // 빛 0 인 곳의 밝기. 0 이면 동굴 벽이 완전히 검어 길을 못 찾는다
  LIGHT_FALLOFF: 0.8,          // 빛 단계가 1 줄 때 밝기 비율. 작을수록 그늘이 급히 어두워진다
  BLOCK_LIGHT_COLOR: 0xffd9a0, // 횃불빛은 하늘빛보다 따뜻한 색
  BLOCK_LIGHT_INTENSITY: 1.1,  // 밤에도 횃불 주변이 낮처럼 보이도록 조명과 상관없이 더하는 밝기
  // NOTE: Part 18 에서 지하를 깊게 하려고 지표 관련 높이를 모두 32 올렸다 (예전: 24 / 3 / 18 / 8 / 12)
  MAX_TERRAIN_HEIGHT: 56,
  MIN_TERRAIN_HEIGHT: 35,
  NOISE_SCALE: 0.03,
  WORLD_SEED: 12345,           // 처음 state 값일 뿐, 시작할 때 main.js 가 무작위 시드로 바꾼다
  SNOW_HEIGHT: 50,
  DIRT_DEPTH: 3,
  UNBREAKABLE_Y: 0,            // 맨 바닥 층을 부수면 세상 밖으로 떨어지므로 보호한다
  MAX_BUILD_HEIGHT: 128,
  WATER_LEVEL: 40,             // 이 높이 미만의 빈칸이 물로 채워진다. 지표의 약 11% 가 호수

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
  IRON_ORE_MAX_Y: 44,          // 철은 깊은 곳에만
  DIAMOND_ORE_CHANCE: 0.0015,  // 돌 칸마다. 석탄·철 확률 구간 뒤에 붙여 기존 광석 자리는 바뀌지 않는다 (Part 23)
  DIAMOND_ORE_MAX_Y: 16,       // 다이아몬드는 아주 깊은 곳에만

  // --- 지하 돌방 (Part 24) ---
  DUNGEON_CHANCE: 0.06,        // 청크마다 돌방이 생길 확률 (지하라 눈에 띄는 비율은 이보다 낮다)
  DUNGEON_MIN_Y: 12,           // 방 바닥(벽 포함) 가장 낮은 높이. 용암 웅덩이(10 이하) 위
  DUNGEON_MAX_Y: 40,           // 방 천장(벽 포함) 가장 높은 높이
  DUNGEON_ROOM_SIZE: { width: 5, height: 4, depth: 5 }, // 비워 두는 안쪽 크기. 벽·바닥·천장이 1칸씩 둘러싼다
  DUNGEON_MIN_COVER: 3,        // 방 천장 위로 최소 이만큼 땅이 덮여 있어야 만든다 (언덕 옆구리로 드러나지 않게)
  DUNGEON_MOSS_RATIO: 0.4,     // 벽·바닥 중 이끼 낀 조약돌 비율 (나머지는 조약돌)
  DUNGEON_LOOT_ROLLS_MIN: 3,   // 전리품 상자에 들어가는 아이템 묶음 수
  DUNGEON_LOOT_ROLLS_MAX: 6,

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
  HUD_ICON_COUNT: 10,              // 체력·방어력·배고픔 아이콘 칸 수 (한 칸 = 최대값 / 10, 반 칸까지 보인다)
  HUD_ARMOR_MAX_DEFENSE: 20,       // 방어력 아이콘 10칸이 가득 차는 방어력 (다이아몬드 한 벌)
  CRAFTING_GRID_SMALL_SIZE: 2,     // 인벤토리만 연 제작 격자 (2×2)
  CRAFTING_GRID_TABLE_SIZE: 3,     // 제작대 제작 격자 (3×3)
  CRAFTING_GRID_MAX_CELLS: 9,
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
  CLOUD_HEIGHT: 100,
  CLOUD_CELL_SIZE: 8,
  CLOUD_GRID_RADIUS: 12,          // 플레이어 주변 몇 칸(셀)까지 구름을 그릴지
  CLOUD_COVERAGE: 0.35,           // 높을수록 구름이 많다 (0~1)
  CLOUD_SPEED: 1.5,               // 초당 이동 블록 수 (+x 방향)

  // --- 물 (Part 13) ---
  SWIM_UP_SPEED: 4,
  WATER_GRAVITY_SCALE: 0.3,
  WATER_MAX_SINK_SPEED: 2,
  WATER_OPACITY: 0.6,
  WATER_EXIT_SPEED: 9,          // 물속에서 벽으로 헤엄치면 이 속도로 솟아 1칸 턱을 넘는다 (점프 8 로는 수면에서 살짝 모자람)
  FLUID_TICK_SECONDS: 0.25,     // 물이 한 칸 흐르는 간격
  MAX_FLUID_UPDATES_PER_TICK: 256, // 한꺼번에 많이 흘러도 프레임이 끊기지 않게 나눈다

  // --- 용암 (Part 21) ---
  LAVA_TICK_SECONDS: 1.5,          // 용암이 한 칸 흐르는 간격 (물 0.25초보다 훨씬 느리다: 피할 시간을 준다)
  LAVA_MOVE_SCALE: 0.35,           // 용암 속 수평 이동 비율 (플레이어·몹 공통)
  LAVA_GRAVITY_SCALE: 0.2,
  LAVA_MAX_SINK_SPEED: 1,
  LAVA_SWIM_UP_SPEED: 2,           // 물(4)보다 느리게 떠오른다
  LAVA_DAMAGE: 6,
  LAVA_DAMAGE_INTERVAL_SECONDS: 0.5, // 플레이어는 피해 뒤 무적 시간(1초) 때문에 실제로는 1초마다 받는다
  LAVA_POOL_MAX_Y: 10,             // 이 높이 이하의 동굴 빈칸은 용암으로 찬다 (깊은 동굴 바닥 웅덩이)
  GRAVEL_NOISE_SCALE: 0.09,
  GRAVEL_THRESHOLD: 0.7,           // 클수록 자갈 덩어리가 작고 드물다 (돌 층에만 생긴다. 0.7 ≈ 돌의 5% 안팎)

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

  // --- 몹 이동·길찾기 (Part 20) ---
  MOB_LOOKAHEAD_DISTANCE: 0.4,  // 몸 끝에서 이만큼 앞 칸을 미리 본다 (작으면 벽에 막힌 뒤에야 점프)
  MOB_MAX_DROP_HEIGHT: 3,       // 이보다 깊은 낭떠러지로는 내려가지 않는다 (낙하 피해를 받기 전 높이)
  MOB_DETOUR_SECONDS: 1.2,      // 벽·낭떠러지 앞에서 옆으로 돌아가는 시간. 그동안 돌던 쪽을 바꾸지 않는다
  MOB_SWIM_UP_SPEED: 1.5,       // 물에서 떠오르는 속도 (크면 수면 위로 튀어 오른다)

  // --- 돌진꾼 (Part 20 3단계, 밤 적대 몹) ---
  CHARGER_NIGHT_COUNT: 2,              // 밤에 플레이어 주변에 유지되는 마릿수
  CHARGER_CAVE_COUNT: 2,               // 낮에 플레이어가 동굴에 있을 때의 마릿수 (동굴 밖이면 0)
  CHARGER_SPAWN_INTERVAL_SECONDS: 6,
  CHARGER_SPAWN_TRIES: 8,              // 한 번 생성할 때 자리를 찾아보는 횟수
  CHARGER_SPAWN_MIN_DISTANCE: 14,      // 돌진 시작 거리보다 멀어야 생기자마자 달려들지 않는다
  CHARGER_SPAWN_MAX_DISTANCE: 26,
  CHARGER_CAVE_SPAWN_MIN_DISTANCE: 8,  // 동굴은 좁아 지표보다 가까이에서 찾는다
  CHARGER_CAVE_SPAWN_MAX_DISTANCE: 16,
  CHARGER_CAVE_SEARCH_HEIGHT: 6,       // 플레이어 발 높이 위아래로 빈칸을 찾는 범위
  CHARGER_CAVE_MIN_DEPTH: 4,           // 자연 지표보다 이만큼 아래여야 동굴로 본다
  CHARGER_DESPAWN_DISTANCE: 48,
  CHARGER_MAX_HEALTH: 40,
  CHARGER_KNOCKBACK: 3,
  CHARGER_SCORE: 2,                    // 좀비(1)보다 위험하므로 점수를 더 준다
  CHARGER_WIDTH: 0.9,                  // 1 미만이어야 1칸 통로를 지나간다
  CHARGER_HEIGHT: 1.3,
  CHARGER_WALK_SPEED: 1.2,
  CHARGER_CHARGE_SPEED: 9,             // 달리는 플레이어(6.5)보다 빠르다: 뒤로 도망치지 말고 옆으로 피해야 한다
  CHARGER_TRIGGER_DISTANCE: 7,         // 이 거리 안에 들어오면 돌진 준비
  CHARGER_TRIGGER_MAX_HEIGHT_DIFF: 1.5,
  CHARGER_WINDUP_SECONDS: 0.8,         // 예고 시간. 이 동안 옆으로 비켜서면 피할 수 있다
  CHARGER_CHARGE_SECONDS: 1.2,         // 최대 돌진 시간 (약 10칸)
  CHARGER_STUN_SECONDS: 2,             // 벽에 부딪힌 뒤 기절: 반격할 기회
  CHARGER_RECOVER_SECONDS: 1.2,        // 돌진이 끝나거나 맞은 뒤 다시 쫓기까지
  CHARGER_HIT_DISTANCE: 1.0,
  CHARGER_DAMAGE: 20,
  CHARGER_PLAYER_LIFT: 5,              // 맞은 플레이어가 살짝 튀어 오른다

  // --- 양 (Part 20 2단계, 평화 동물) ---
  SHEEP_MAX_COUNT: 6,              // 플레이어 주변에 함께 있을 수 있는 최대 마릿수
  SHEEP_SPAWN_INTERVAL_SECONDS: 4,
  SHEEP_SPAWN_MIN_DISTANCE: 10,    // 눈앞에서 갑자기 생기지 않게
  SHEEP_SPAWN_MAX_DISTANCE: 28,
  SHEEP_SPAWN_TRIES: 6,            // 한 번 생성할 때 잔디 자리를 찾아보는 횟수
  SHEEP_DESPAWN_DISTANCE: 56,      // 좀비보다 멀다: 우리를 만들어 모아 둔 양이 쉽게 사라지지 않게
  SHEEP_MAX_HEALTH: 30,
  SHEEP_WALK_SPEED: 0.8,
  SHEEP_FLEE_SPEED: 3.2,           // 걷는 플레이어(5)보다 느려 쫓아갈 수 있다
  SHEEP_FLEE_SECONDS: 4,
  SHEEP_WANDER_MIN_SECONDS: 1.5,   // 한 번 걷거나 서 있는 시간 범위
  SHEEP_WANDER_MAX_SECONDS: 4,
  SHEEP_IDLE_CHANCE: 0.5,          // 다음 행동이 '서 있기' 일 확률
  SHEEP_WIDTH: 0.8,
  SHEEP_HEIGHT: 1.1,
  SHEEP_KNOCKBACK: 3,
  SHEEP_WOOL_DROP_MIN: 1,
  SHEEP_WOOL_DROP_MAX: 2,
  SHEEP_SHEAR_WOOL_MIN: 1,         // 가위로 깎을 때 나오는 양털 (Part 22)
  SHEEP_SHEAR_WOOL_MAX: 3,
  SHEEP_WOOL_REGROW_SECONDS: 60,   // 털을 깎인 뒤 다시 자라기까지
  SHEARED_SHEEP_COLOR: 0xc49c86,   // 털 깎인 몸통·꼬리 색 (분홍빛 맨살: 털 색과 한눈에 구분되게)

  // --- 농사 (Part 22) ---
  TALL_GRASS_CHANCE: 0.12,         // 잔디 기둥마다 잡초가 날 확률
  SEED_DROP_CHANCE: 0.25,          // 잡초를 부술 때 씨앗이 나올 확률
  FARM_TICK_SECONDS: 5,            // 경작지 수분·작물 성장을 검사하는 간격
  FARMLAND_WATER_RADIUS: 4,        // 경작지와 같은 높이·한 칸 위에서 이 거리(가로·세로) 안에 물이 있으면 젖는다
  WHEAT_GROWTH_CHANCE: 0.35,       // 젖은 경작지 위 밀이 검사 한 번에 한 단계 자랄 확률 (평균 약 14초 / 단계)
  FARMLAND_REVERT_CHANCE: 0.25,    // 마르고 작물도 없는 경작지가 검사 한 번에 흙으로 돌아갈 확률 (괭이질 직후 바로 되돌지 않게)
  WHEAT_SEED_DROP_MIN: 1,          // 다 자란 밀을 거둘 때 밀 1개와 함께 나오는 씨앗
  WHEAT_SEED_DROP_MAX: 3,
  SHEARS_DURABILITY: 120,
  BREAD_HUNGER: 40,
  PLANT_ALPHA_TEST: 0.5,           // 잡초·작물 그림에서 이보다 투명한 픽셀은 그리지 않는다

  // --- 방어구 (Part 23) ---
  ARMOR_REDUCTION_PER_POINT: 0.04, // 방어력 1 당 줄어드는 피해 비율 (다이아몬드 한 벌 20 → 80%)
  ARMOR_MAX_REDUCTION: 0.8,        // 아무리 입어도 피해가 0 이 되지는 않게

  // --- 활과 화살 (Part 23) ---
  FLINT_DROP_CHANCE: 0.15,         // 자갈을 캘 때 자갈 대신 부싯돌이 나올 확률
  BOW_DURABILITY: 200,
  BOW_MIN_CHARGE_SECONDS: 0.2,     // 이보다 짧게 당겼다 놓으면 쏘지 않는다 (우클릭 한 번에 화살이 새지 않게)
  BOW_FULL_CHARGE_SECONDS: 1.0,    // 이만큼 당기면 가장 멀리·세게
  BOW_PULL_DISTANCE: 0.18,         // 다 당겼을 때 손이 몸 쪽으로 당겨지는 거리 (손 장면 단위)
  ARROW_MIN_SPEED: 12,             // 초당 블록. 살짝 당기면 가까이 떨어진다
  ARROW_MAX_SPEED: 45,             // 한 프레임(최대 0.05초)에 2칸 넘게 날아가므로 선분으로 충돌을 본다
  ARROW_MIN_DAMAGE: 6,
  ARROW_MAX_DAMAGE: 30,            // 다 당긴 화살 두 발이면 좀비(50) 처치
  ARROW_GRAVITY: 15,               // 플레이어 중력(20)보다 약하게: 멀리 날아가는 느낌
  ARROW_MAX_FLIGHT_SECONDS: 6,     // 아무것도 못 맞히고 날아가는 화살 정리
  ARROW_STUCK_SECONDS: 10,         // 블록에 꽂힌 화살이 남아 있는 시간
  ARROW_LENGTH: 0.6,

  // --- 체력 ---
  PLAYER_MAX_HEALTH: 100,
  INVINCIBLE_SECONDS: 1,       // 없으면 좀비에 닿는 순간 매 프레임 피해를 입어 즉사한다
  HEAL_DELAY_SECONDS: 5,
  HEAL_PER_SECOND: 2,

  // --- 배고픔 (Part 19) ---
  HUNGER_MAX: 100,
  HUNGER_DRAIN_PER_SECOND: 0.08,    // 가만히 있어도 줄어든다. 가득 찬 배가 약 20분 간다
  SPRINT_HUNGER_PER_SECOND: 0.35,   // 달리면 더 빨리 배고프다
  HUNGER_PER_HEALTH: 0.5,           // 체력 1 을 회복할 때 쓰는 배고픔
  HEAL_MIN_HUNGER: 60,              // 배가 이만큼은 차 있어야 체력이 회복된다
  SPRINT_MIN_HUNGER: 20,            // 이보다 배고프면 달릴 수 없다
  STARVE_INTERVAL_SECONDS: 4,       // 배고픔 0 일 때 피해 간격
  STARVE_DAMAGE: 5,
  STARVE_MIN_HEALTH: 10,            // 굶주림만으로는 죽지 않는다 (조작 실수 없이 잠깐 자리를 비워도 살아 있게)
  EAT_COOLDOWN_SECONDS: 0.4,        // 우클릭을 누르고 있어도 한 번에 여러 개를 먹지 않게

  // --- 화로·상자·침대 (Part 19) ---
  SMELT_SECONDS: 5,                 // 아이템 하나를 굽는 시간
  CHEST_SLOT_COUNT: 27,
  BED_ZOMBIE_CHECK_DISTANCE: 8,     // 이 거리 안에 좀비·돌진꾼이 있으면 잘 수 없다
  MESSAGE_SECONDS: 2.5,             // 화면 가운데 알림이 떠 있는 시간

  // --- 떨어지는 블록: 모래·자갈 (Part 21) ---
  FALLING_BLOCK_GRAVITY: 20,             // 플레이어 중력(GRAVITY)과 같게: 같이 떨어질 때 어긋나 보이지 않게
  FALLING_BLOCK_MAX_SPEED: 30,           // 블록/초. 높은 곳에서 떨어져도 화면에서 놓치지 않을 속도
  MAX_FALL_CHECKS_PER_FRAME: 128,        // 한 프레임에 낙하 여부를 검사하는 칸 수 (긴 기둥도 몇 프레임에 나눠 처리)

  // --- F3 디버그 화면 (Part 21) ---
  DEBUG_REFRESH_SECONDS: 0.25,      // 글자를 다시 쓰는 간격 (매 프레임 쓰면 숫자가 떨려 읽기 어렵다)
  DEBUG_LIGHT_REFRESH_SECONDS: 1,   // 빛 단계는 청크 하나를 다시 계산해야 해서 더 드물게

  // --- 조작·시스템 (Part 15) ---
  MOUSE_SENSITIVITY: 0.002,    // PointerLockControls 의 기본 회전량과 같은 값
  MIN_MOUSE_SENSITIVITY: 0.0005,
  MAX_MOUSE_SENSITIVITY: 0.006,
  DEFAULT_VOLUME: 0.5,

  // --- 몹 대기음 (sound.js 합성, mob-sounds.js) ---
  MOB_SOUND_DISTANCE: 16,                 // 이보다 먼 몹은 소리를 내지 않는다. 가까울수록 크게 (1 - 거리/이 값)
  MOB_SOUND_MIN_SECONDS: 6,               // 몹 하나가 다음 대기음을 내기까지 걸리는 시간 범위
  MOB_SOUND_MAX_SECONDS: 14,
  MOB_SOUND_GLOBAL_COOLDOWN_SECONDS: 1.5, // 어떤 몹이 소리를 내면 이 시간 동안은 다른 몹이 소리를 내지 않는다 (겹침 방지)

  // --- 배경음악 (music.js 합성) ---
  MUSIC_VOLUME: 0.22,                     // 효과음 음량(마스터)에 곱해진다. 효과음보다 작게
  MUSIC_START_DELAY_SECONDS: 4,           // 소리가 처음 허용된 뒤 첫 선율까지
  MUSIC_REST_MIN_SECONDS: 15,             // 선율 사이 고요한 휴지기
  MUSIC_REST_MAX_SECONDS: 25,
  MUSIC_NOTE_SECONDS: 0.9,                // 한 박 길이. 느리고 서정적으로
  MUSIC_PHRASE_MIN_NOTES: 6,
  MUSIC_PHRASE_MAX_NOTES: 10,
  MUSIC_FADE_SECONDS: 1.2,                // BGM 을 끌 때 줄어드는 시간
};

// PointerLockControls 내부 회전 계수. pointerSpeed = 감도 / 이 값
export const BASE_MOUSE_SENSITIVITY = 0.002;

// localStorage 키 형식: 프로젝트명:용도:버전
export const STORAGE_KEYS = {
  SETTINGS: 'voxelWorld:settings:v1',
  // 월드 진행을 저장하던 예전 키. 이제 쓰지 않고, 처음 불러올 때 지운다 (storage.js)
  LEGACY_V1_CHANGED_BLOCKS: 'voxelWorld:changedBlocks:v1',
  LEGACY_V2_SAVE_DATA: 'voxelWorld:saveData:v2',
};

export const TEXTURE_FOLDER = 'assets/textures/';

/**
 * 블록 종류. 블록은 그대로 아이템이기도 하다 (핫바에 들고 설치).
 * color: 텍스처 로딩 실패 시 색이자 파편 색
 * hardnessSec: 맨손으로 캐는 시간. 맞는 도구(toolKind)면 도구 speed 로 나눈다
 * requiredTier: 이 등급 이상의 곡괭이로 캐야 drop 이 나온다 (나무 1, 돌 2, 철 3, 다이아몬드 4)
 * replaceDrop: { itemType, chance } 확률로 drop 대신 나오는 아이템 (자갈 → 부싯돌)
 * drop: 캤을 때 떨어지는 아이템 (null 이면 없음)
 * lightLevel: 스스로 내는 빛 (없으면 0)
 * shape: 정육면체가 아닌 모양 ('torch' 가는 막대, 'bed' 낮은 판, 'farmland' 살짝 낮은 판, 'cross' X자 판 두 장). 모양 크기는 chunk-mesher.js 의 SHAPE_SIZES
 * isPassable: true 면 몸이 통과한다 (횃불)
 * container: 'chest' / 'furnace' 면 우클릭으로 여는 보관함 (containers.js)
 * bonusDrop: { itemType, chance } 캘 때 확률로 더 떨어지는 아이템
 * fluidLevel: 물·용암이면 흐름 단계 (0 = 원천)
 * fluidKind: 'water' / 'lava' (fluidLevel 이 있는 블록만)
 * hasGravity: true 면 아래가 비면 떨어진다 (모래·자갈, falling-blocks.js)
 * isBlockOnly: true 면 아이템이 아니다 (인벤토리에 넣거나 설치할 수 없다: 잡초·작물·경작지)
 * extraDrop: { itemType, minCount, maxCount } 캘 때 함께 떨어지는 아이템 (다 자란 밀의 씨앗)
 * cropStage: 밀 성장 단계 (0 ~ MAX_WHEAT_STAGE)
 */
export const BLOCK_TYPES = {
  grass: { name: '잔디', color: 0x5fa83a, top: 'grass-top.png', side: 'grass-side.png', bottom: 'dirt.png', hardnessSec: 0.9, toolKind: 'shovel', drop: 'dirt' },
  dirt: { name: '흙', color: 0x865c3a, top: 'dirt.png', side: 'dirt.png', bottom: 'dirt.png', hardnessSec: 0.75, toolKind: 'shovel', drop: 'dirt' },
  sand: { name: '모래', color: 0xdecf9f, top: 'sand.png', side: 'sand.png', bottom: 'sand.png', hardnessSec: 0.75, toolKind: 'shovel', drop: 'sand', hasGravity: true },
  gravel: { name: '자갈', color: 0x7a7672, top: 'gravel.png', side: 'gravel.png', bottom: 'gravel.png', hardnessSec: 0.9, toolKind: 'shovel', drop: 'gravel', hasGravity: true, replaceDrop: { itemType: 'flint', chance: CONFIG.FLINT_DROP_CHANCE } },
  snow: { name: '눈', color: 0xf2f6fa, top: 'snow.png', side: 'snow.png', bottom: 'snow.png', hardnessSec: 0.5, toolKind: 'shovel', drop: 'snow' },
  stone: { name: '돌', color: 0x87878c, top: 'stone.png', side: 'stone.png', bottom: 'stone.png', hardnessSec: 7.5, toolKind: 'pickaxe', requiredTier: 1, drop: 'stone' },
  coal_ore: { name: '석탄 광석', color: 0x4a4a4e, top: 'coal-ore.png', side: 'coal-ore.png', bottom: 'coal-ore.png', hardnessSec: 12, toolKind: 'pickaxe', requiredTier: 1, drop: 'coal' },
  iron_ore: { name: '철 광석', color: 0x9a8a80, top: 'iron-ore.png', side: 'iron-ore.png', bottom: 'iron-ore.png', hardnessSec: 12, toolKind: 'pickaxe', requiredTier: 2, drop: 'iron_ore' },
  // 철 곡괭이 이상으로 캐야 다이아몬드가 나온다 (화로 없이 바로 보석)
  diamond_ore: { name: '다이아몬드 광석', color: 0x5cdbd5, top: 'diamond-ore.png', side: 'diamond-ore.png', bottom: 'diamond-ore.png', hardnessSec: 15, toolKind: 'pickaxe', requiredTier: 3, drop: 'diamond' },
  log: { name: '통나무', color: 0x664c2e, top: 'log-top.png', side: 'log-side.png', bottom: 'log-top.png', hardnessSec: 3, toolKind: 'axe', drop: 'log' },
  leaves: { name: '나뭇잎', color: 0x3a7d30, top: 'leaves.png', side: 'leaves.png', bottom: 'leaves.png', hardnessSec: 0.3, toolKind: 'sword', drop: null, bonusDrop: { itemType: 'apple', chance: 0.08 } },
  // 경작지: 괭이로 잔디·흙을 갈아 만든다. 물이 가까우면 젖은 경작지가 된다 (farming.js). 캐면 흙
  farmland: { name: '경작지', color: 0x845c3a, top: 'farmland.png', side: 'dirt.png', bottom: 'dirt.png', hardnessSec: 0.75, toolKind: 'shovel', drop: 'dirt', shape: 'farmland', isBlockOnly: true },
  farmland_wet: { name: '젖은 경작지', color: 0x54382a, top: 'farmland-wet.png', side: 'dirt.png', bottom: 'dirt.png', hardnessSec: 0.75, toolKind: 'shovel', drop: 'dirt', shape: 'farmland', isBlockOnly: true },
  // 잡초: 잔디 위에 자연히 난다. 몸이 통과하고 바로 부서지며, 확률로 씨앗이 나온다
  tall_grass: { name: '잡초', color: 0x58a034, top: 'tall-grass.png', side: 'tall-grass.png', bottom: 'tall-grass.png', hardnessSec: 0, toolKind: null, drop: null, bonusDrop: { itemType: 'wheat_seeds', chance: CONFIG.SEED_DROP_CHANCE }, shape: 'cross', isPassable: true, isBlockOnly: true },
  wood: { name: '널빤지', color: 0xa8783f, top: 'wood.png', side: 'wood.png', bottom: 'wood.png', hardnessSec: 3, toolKind: 'axe', drop: 'wood' },
  crafting_table: { name: '제작대', color: 0x9a6b3c, top: 'crafting-table-top.png', side: 'crafting-table-side.png', bottom: 'wood.png', hardnessSec: 3.75, toolKind: 'axe', drop: 'crafting_table' },
  brick: { name: '벽돌', color: 0xaa4637, top: 'brick.png', side: 'brick.png', bottom: 'brick.png', hardnessSec: 10, toolKind: 'pickaxe', requiredTier: 1, drop: 'brick' },
  torch: { name: '횃불', color: 0xffc040, top: 'torch-top.png', side: 'torch.png', bottom: 'torch.png', hardnessSec: 0, toolKind: null, drop: 'torch', lightLevel: 14, shape: 'torch', isPassable: true },
  furnace: { name: '화로', color: 0x6e6e72, top: 'furnace-top.png', side: 'furnace-side.png', bottom: 'furnace-top.png', hardnessSec: 10, toolKind: 'pickaxe', requiredTier: 1, drop: 'furnace', container: 'furnace' },
  chest: { name: '상자', color: 0x9a6b3c, top: 'chest-top.png', side: 'chest-side.png', bottom: 'chest-top.png', hardnessSec: 3.75, toolKind: 'axe', drop: 'chest', container: 'chest' },
  bed: { name: '침대', color: 0xb83a3a, top: 'bed-top.png', side: 'bed-side.png', bottom: 'wood.png', hardnessSec: 0.3, toolKind: null, drop: 'bed', shape: 'bed' },
  // 지하 돌방의 벽·바닥 (Part 24). 조약돌과 같은 단단함
  mossy_cobblestone: { name: '이끼 낀 조약돌', color: 0x5f7a52, top: 'mossy-cobblestone.png', side: 'mossy-cobblestone.png', bottom: 'mossy-cobblestone.png', hardnessSec: 7.5, toolKind: 'pickaxe', requiredTier: 1, drop: 'mossy_cobblestone' },
  cobblestone: { name: '조약돌', color: 0x7b7b80, top: 'cobblestone.png', side: 'cobblestone.png', bottom: 'cobblestone.png', hardnessSec: 7.5, toolKind: 'pickaxe', requiredTier: 1, drop: 'cobblestone' },
  // 가장 단단한 블록: 철 곡괭이로만 캔다 (용암 원천을 물로 굳힌 것)
  obsidian: { name: '흑요석', color: 0x1e1528, top: 'obsidian.png', side: 'obsidian.png', bottom: 'obsidian.png', hardnessSec: 60, toolKind: 'pickaxe', requiredTier: 3, drop: 'obsidian' },
  water: { name: '물', color: 0x3a7bd5, fluidLevel: 0, fluidKind: 'water' }, // 원천 물. 반투명 단색. 충돌·조준·아이템 대상이 아니다
  // 원천 용암. 물과 달리 불투명한 텍스처로 그리고 스스로 빛난다. 충돌·조준·아이템 대상이 아니다
  lava: { name: '용암', color: 0xe8581c, top: 'lava.png', side: 'lava.png', bottom: 'lava.png', fluidLevel: 0, fluidKind: 'lava', lightLevel: 15 },
};

// 흐르는 물·용암: 단계 1~최대 (클수록 원천에서 멀고 수면이 낮다). 아이템이 아니고, 원천처럼 헤엄친다.
// NOTE: 블록 데이터는 칸마다 종류 번호 하나뿐이라 흐름 단계를 종류로 나눠 담는다 (fluids.js)
export const MAX_FLOW_LEVEL = 7;
export const MAX_LAVA_FLOW_LEVEL = 3;  // 용암은 물보다 짧게 번진다
for (let level = 1; level <= MAX_FLOW_LEVEL; level++) {
  BLOCK_TYPES[`water_flow_${level}`] = { name: '흐르는 물', color: BLOCK_TYPES.water.color, fluidLevel: level, fluidKind: 'water' };
}
for (let level = 1; level <= MAX_LAVA_FLOW_LEVEL; level++) {
  BLOCK_TYPES[`lava_flow_${level}`] = { ...BLOCK_TYPES.lava, name: '흐르는 용암', fluidLevel: level };
}

// 밀 작물: wheat_0(갓 심음) ~ wheat_3(다 자람). 단계를 종류로 나눠 담는다 (물 흐름 단계와 같은 방식).
// 덜 자란 밀을 캐면 씨앗만 돌려받고, 다 자란 밀은 밀 1개 + 씨앗 몇 개
export const MAX_WHEAT_STAGE = 3;
for (let stage = 0; stage <= MAX_WHEAT_STAGE; stage++) {
  const isRipe = stage === MAX_WHEAT_STAGE;
  BLOCK_TYPES[`wheat_${stage}`] = {
    name: isRipe ? '다 자란 밀' : '밀', color: isRipe ? 0xd8b04c : 0x68a83c,
    top: `wheat-${stage}.png`, side: `wheat-${stage}.png`, bottom: `wheat-${stage}.png`,
    hardnessSec: 0, toolKind: null, drop: isRipe ? 'wheat' : 'wheat_seeds',
    extraDrop: isRipe ? { itemType: 'wheat_seeds', minCount: CONFIG.WHEAT_SEED_DROP_MIN, maxCount: CONFIG.WHEAT_SEED_DROP_MAX } : null,
    shape: 'cross', isPassable: true, isBlockOnly: true, cropStage: stage,
  };
}

// 도구 재료 등급. speed: 맞는 블록을 캘 때 맨손 대비 몇 배 빠른지
const TOOL_MATERIALS = {
  wooden: { name: '나무', tier: 1, speed: 4, durability: 60, damageBonus: 0, ingredient: 'wood', color: 0xa8783f },
  stone: { name: '돌', tier: 2, speed: 6, durability: 130, damageBonus: 3, ingredient: 'stone', color: 0x87878c },
  iron: { name: '철', tier: 3, speed: 8, durability: 250, damageBonus: 6, ingredient: 'iron_ingot', color: 0xd7d7de },
  diamond: { name: '다이아몬드', tier: 4, speed: 10, durability: 1000, damageBonus: 9, ingredient: 'diamond', color: 0x5cdbd5 },
};

// 도구 모양별 이름·기본 공격력·재료 개수
const TOOL_KINDS = {
  pickaxe: { name: '곡괭이', baseDamage: 12, materialCount: 3, stickCount: 2 },
  axe: { name: '도끼', baseDamage: 15, materialCount: 3, stickCount: 2 },
  shovel: { name: '삽', baseDamage: 11, materialCount: 1, stickCount: 2 },
  sword: { name: '검', baseDamage: 20, materialCount: 2, stickCount: 1 },
  hoe: { name: '괭이', baseDamage: 10, materialCount: 2, stickCount: 2 }, // 우클릭으로 잔디·흙을 경작지로 간다
};

/**
 * 블록이 아닌 아이템 (재료·도구). icon 은 assets/textures 안의 투명 배경 그림.
 * tool: { kind, tier, speed, durability, attackDamage }
 * armor: { slotIndex, defense, durability } 입는 방어구 (ARMOR_PIECES)
 * food: { hunger } 먹으면 채워지는 배고픔
 */
export const ITEM_TYPES = {
  stick: { name: '막대기', icon: 'stick.png', color: 0x78552f, maxStack: 64 },
  coal: { name: '석탄', icon: 'coal.png', color: 0x28282c, maxStack: 64 },
  iron_ingot: { name: '철 주괴', icon: 'iron-ingot.png', color: 0xd7d7de, maxStack: 64 },
  apple: { name: '사과', icon: 'apple.png', color: 0xd0302a, maxStack: 64, food: { hunger: 20 } },
  baked_apple: { name: '구운 사과', icon: 'baked-apple.png', color: 0x9a4a20, maxStack: 64, food: { hunger: 35 } },
  wool: { name: '양털', icon: 'wool.png', color: 0xeae2c8, maxStack: 64 },
  wheat_seeds: { name: '밀 씨앗', icon: 'wheat-seeds.png', color: 0x60963a, maxStack: 64 }, // 경작지에 우클릭으로 심는다
  wheat: { name: '밀', icon: 'wheat.png', color: 0xdcb854, maxStack: 64 },
  bread: { name: '빵', icon: 'bread.png', color: 0xc8843e, maxStack: 64, food: { hunger: CONFIG.BREAD_HUNGER } },
  // 가위: 양을 우클릭해 죽이지 않고 털을 깎는다. 쓸 때마다 내구도가 닳는다
  shears: {
    name: '가위', icon: 'shears.png', color: 0xd6d6de, maxStack: 1,
    tool: { kind: 'shears', tier: 0, speed: 1, durability: CONFIG.SHEARS_DURABILITY, attackDamage: CONFIG.HAND_ATTACK_DAMAGE },
  },
  diamond: { name: '다이아몬드', icon: 'diamond.png', color: 0x5cdbd5, maxStack: 64 },
  flint: { name: '부싯돌', icon: 'flint.png', color: 0x46464c, maxStack: 64 },
  arrow: { name: '화살', icon: 'arrow.png', color: 0x7c5934, maxStack: 64 },
  // 활: 우클릭을 누르고 있으면 당기고, 떼면 화살 하나를 쏜다 (bow.js). 쏠 때마다 내구도가 닳는다
  bow: {
    name: '활', icon: 'bow.png', color: 0x7c5934, maxStack: 1,
    tool: { kind: 'bow', tier: 0, speed: 1, durability: CONFIG.BOW_DURABILITY, attackDamage: CONFIG.HAND_ATTACK_DAMAGE },
  },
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
 * needsTable: true 면 제작대 근처에서만 가능하다. 철 주괴는 화로에서 굽는다 (SMELTING_RECIPES).
 */
export const RECIPES = [
  { result: 'wood', count: 4, ingredients: { log: 1 }, needsTable: false },
  { result: 'stick', count: 4, ingredients: { wood: 2 }, needsTable: false },
  { result: 'crafting_table', count: 1, ingredients: { wood: 4 }, needsTable: false },
  { result: 'brick', count: 2, ingredients: { dirt: 2, sand: 2 }, needsTable: true },
  { result: 'torch', count: 4, ingredients: { coal: 1, stick: 1 }, needsTable: false },
  { result: 'furnace', count: 1, ingredients: { stone: 8 }, needsTable: true },
  { result: 'chest', count: 1, ingredients: { wood: 8 }, needsTable: true },
  // 나뭇잎은 캐도 나오지 않으므로 나무로만 만든다
  { result: 'bed', count: 1, ingredients: { wool: 3, wood: 3 }, needsTable: true },
  { result: 'bread', count: 1, ingredients: { wheat: 3 }, needsTable: false },
  { result: 'shears', count: 1, ingredients: { iron_ingot: 2 }, needsTable: false },
  // 실·깃털을 줄 동물이 없어 활은 실 대신 양털, 화살은 깃털 없이 만든다
  { result: 'bow', count: 1, ingredients: { stick: 3, wool: 3 }, needsTable: true },
  { result: 'arrow', count: 4, ingredients: { flint: 1, stick: 1 }, needsTable: false },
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

// ===== 방어구 (Part 23) =====
// 부위: slotIndex 는 state.armor 의 칸 (0 투구 ~ 3 부츠). durabilityBase × 재료 배수 = 내구도
export const ARMOR_PIECES = {
  helmet: { name: '투구', slotIndex: 0, materialCount: 5, durabilityBase: 11 },
  chestplate: { name: '흉갑', slotIndex: 1, materialCount: 8, durabilityBase: 16 },
  leggings: { name: '각반', slotIndex: 2, materialCount: 7, durabilityBase: 15 },
  boots: { name: '부츠', slotIndex: 3, materialCount: 4, durabilityBase: 13 },
};
export const ARMOR_SLOT_COUNT = 4;
// 재료별 부위 방어력 [투구, 흉갑, 각반, 부츠]. 한 벌 합: 양털 7, 철 15, 다이아몬드 20
const ARMOR_MATERIALS = {
  wool: { name: '양털', ingredient: 'wool', defenseBySlot: [1, 3, 2, 1], durabilityMultiplier: 5, color: 0xeae2c8 },
  iron: { name: '철', ingredient: 'iron_ingot', defenseBySlot: [2, 6, 5, 2], durabilityMultiplier: 15, color: 0xd7d7de },
  diamond: { name: '다이아몬드', ingredient: 'diamond', defenseBySlot: [3, 8, 6, 3], durabilityMultiplier: 33, color: 0x5cdbd5 },
};
for (const [materialKey, material] of Object.entries(ARMOR_MATERIALS)) {
  for (const [pieceKey, piece] of Object.entries(ARMOR_PIECES)) {
    const itemType = `${materialKey}_${pieceKey}`;
    ITEM_TYPES[itemType] = {
      name: `${material.name} ${piece.name}`,
      icon: `${materialKey}-${pieceKey}.png`,
      color: material.color,
      maxStack: 1,
      armor: {
        slotIndex: piece.slotIndex,
        defense: material.defenseBySlot[piece.slotIndex],
        durability: piece.durabilityBase * material.durabilityMultiplier,
      },
    };
    RECIPES.push({ result: itemType, count: 1, ingredients: { [material.ingredient]: piece.materialCount }, needsTable: true });
  }
}

/**
 * 돌방 전리품 상자 표 (Part 24). 묶음마다 weight 비율로 하나를 뽑아 minCount~maxCount 개를 빈칸에 넣는다.
 * 다이아몬드는 드물게, 생존에 바로 쓰는 것(빵·화살·씨앗)은 흔하게
 */
export const DUNGEON_LOOT_TABLE = [
  { itemType: 'iron_ingot', weight: 10, minCount: 1, maxCount: 4 },
  { itemType: 'diamond', weight: 3, minCount: 1, maxCount: 2 },
  { itemType: 'wheat_seeds', weight: 10, minCount: 2, maxCount: 6 },
  { itemType: 'bread', weight: 10, minCount: 1, maxCount: 3 },
  { itemType: 'arrow', weight: 8, minCount: 4, maxCount: 12 },
  { itemType: 'flint', weight: 6, minCount: 1, maxCount: 4 },
  { itemType: 'coal', weight: 8, minCount: 2, maxCount: 6 },
  { itemType: 'apple', weight: 5, minCount: 1, maxCount: 3 },
];

// 화로에서 굽기: 재료 1개 → 결과 1개
export const SMELTING_RECIPES = {
  iron_ore: 'iron_ingot',
  apple: 'baked_apple',
  log: 'coal', // 숯 대신 석탄으로 단순화: 석탄 광석을 못 찾아도 횃불을 만들 수 있다
};

// 화로 연료: 아이템 하나가 타는 시간(초). 석탄 하나로 8개를 굽는다
export const FUEL_SECONDS = {
  coal: 40,
  log: 7.5,
  wood: 7.5,
  stick: 2.5,
};

// 핫바 칸 번호 키 (1~9)
export const INVENTORY_KEY_CODES = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6', 'Digit7', 'Digit8', 'Digit9'];

export const MOUSE_BUTTON = {
  LEFT: 0,
  RIGHT: 2,
};
