# 외부 자료 출처·라이선스

| 자료 | 출처 | 라이선스 |
|---|---|---|
| Three.js 0.160.0 (SimplexNoise, PointerLockControls 포함) | https://threejs.org (jsDelivr CDN) | MIT |
| 텍스처 82장 (`assets/textures/*.png`, 아래 목록) | 이 프로젝트에서 직접 생성한 16×16 픽셀 그림 | 자체 제작 |
| 금 가는 효과 그림 | 외부 이미지 없음. `src/interaction.js` 에서 캔버스로 생성 | 자체 제작 |
| 좀비·양·돌진꾼·손·구름·화살·떨어지는 블록 모양 | 외부 모델 없음. 코드에서 상자 모양과 단색 재질로 생성 | 자체 제작 |
| UI 아이콘 11장 (`assets/ui/*.png`, 아래 목록) | 이 프로젝트에서 직접 생성한 16×16 픽셀 그림 | 자체 제작 |
| 창·버튼·칸 모양 | 외부 이미지·폰트 없음. `style.css` 의 입체 테두리·점 무늬(자체 팔레트)와 시스템 글꼴 | 자체 제작 |
| 효과음 28종 (아래 목록) | 외부 음원 없음. `src/sound.js` 에서 Web Audio API 로 실시간 합성 | 자체 제작 |
| 배경음악(BGM) | 외부 음원 없음. `src/music.js` 가 5음 음계 선율을 실시간 합성 (아래 설명) | 자체 제작 |

## 텍스처 목록 (`assets/textures/`)

- **지형 블록**: grass-top, grass-side, dirt, stone, sand, snow, gravel, lava, obsidian, cobblestone, mossy-cobblestone, coal-ore, iron-ore, diamond-ore, log-top, log-side, leaves
- **식물·밭**: tall-grass, wheat-0 ~ wheat-3, farmland, farmland-wet
- **설치 블록**: wood, brick, crafting-table-top, crafting-table-side, furnace-top, furnace-side, chest-top, chest-side, bed-top, bed-side, torch, torch-top, wool
- **재료**: stick, coal, iron-ingot, diamond, flint, arrow, wheat-seeds, wheat
- **음식**: apple, baked-apple, bread
- **도구** (wooden / stone / iron / diamond × pickaxe·axe·shovel·sword·hoe, 20장), shears, bow
- **방어구** (wool / iron / diamond × helmet·chestplate·leggings·boots, 12장)

## 효과음 목록 (`src/sound.js`, 이름은 SOUND_RECIPES 키)

break, pickup, eat, containerOpen, toolBreak, craft, mineHit, place, step, jump, swim, zombieHit, zombieDeath,
animalHit, chargerWindup, chargerHit, chargerBump, till, shear, bowShoot, arrowHit, armorBreak, lavaHiss, playerHurt, gameOver,
zombieGroan(좀비 으르렁 대기음), sheepBleat(양 울음), chargerBreath(돌진꾼 저음 호흡)

- 몹 대기음은 `src/mob-sounds.js` 가 16칸 안의 몹만 거리에 따라 작게 내고, 전역 쿨타임으로 겹치지 않게 한다.

## 배경음악 (`src/music.js`)

- C 장조 5음 음계(도·레·미·솔·라) 안에서 무작위로 고른 6~10음 선율. 피아노풍 음 = 삼각파 + 한 옥타브 위 사인파, 2.4초에 걸쳐 잦아든다.
- 선율 아래에 사인파 3개 화음(패드)을 저역 통과 필터로 부드럽게 깔고, 선율 사이에는 15~25초 쉰다.
- 특정 곡의 선율·화성 진행을 옮기지 않았다 (실행할 때마다 새로 만들어진다).

## UI 아이콘 목록 (`assets/ui/`)

- heart / heart-empty (체력), armor / armor-empty (방어력 방패), hunger / hunger-empty (배고픔 빵)
- flame / flame-empty, progress-arrow / progress-arrow-empty (화로 게이지·제작 화살표), logo-block (타이틀 로고 옆 블록)
- 하트·방패·빵·불꽃·화살표 모양은 규칙(원·삼각형 조합 등)으로 픽셀을 찍어 만들었다.

> 특정 상용 게임의 이름·텍스처·소리·로고는 쓰지 않았다. 텍스처는 Python(Pillow) 스크립트로 픽셀을 직접 찍어 만들었다.
