# Voxel World

작업 전에 아래 문서를 읽고 따른다.

@game-project-guide.md
@advanced-guide.md
@coding-conventions.md

## 진행 상황
- [x] Part 1~10 (game-project-guide.md)
- [x] 1단계: src/ 모듈 분리, state 중앙화, 실무 모드 주석
- [x] 2단계: dt 클램핑, 가려진 블록 제외 + InstancedMesh, 좀비 재질 dispose
- [x] Part 11. 전투 시스템과 좀비 처치
- [x] Part 12. 낮/밤 사이클과 자연 회복
- [x] Part 13. 물 블록과 수영
- [x] Part 14. 효과음 (Web Audio 합성)
- [x] Part 15. 무새로고침 재시작, 일시정지 설정창
- [x] Part 16. 저장 v1 → v2

- [x] 장르 기능: 조준 테두리, 누르고 있기 채굴(금 효과), 나무·모래, 9칸 핫바(개수·휠), 달리기(W 두 번)·웅크리기, 낙하 피해, 1인칭 손, 구름
- [x] 장르 기능 2: 인벤토리 36칸(E)·제작(제작대), 도구(곡괭이·도끼·삽·검, 나무/돌/철, 내구도), 떨어진 아이템 줍기, 바이옴(들판·숲·사막·산맥)·동굴·광석(석탄·철), 새 월드(무작위 시드)
- [x] Part 17. 렌더링 최적화: 청크 블록 배열(Uint8Array), 보이는 면만 메시(청크당 그리기 2번), 텍스처 아틀라스, 모서리 그림자(AO), 시간 예산 청크 생성, 렌더 거리 최대 12
- [x] Part 18. 조명과 월드 높이: 하늘빛·블록빛 전파(0~15), 동굴 어두움, 횃불(빛 14, 통과, 단단한 블록 위에만), 월드 높이 128·지표 +32 (TERRAIN_VERSION 3)
- [x] Part 19. 생존 시스템: 배고픔·음식(사과·구운 사과), 화로·제련, 침대(부활 지점·밤 넘기기), 상자, 사망 시 아이템 떨어뜨림·부활, 물 흐름, 물가로 헤엄쳐 올라오기
- [x] Part 20. 생물과 몹: 길찾기 개선, 평화 동물(양), 밤 적대 몹(돌진꾼: 밤 지표·낮 동굴, 예고 후 돌진, 벽에 부딪히면 기절)
- [x] Part 21. F3 디버그 화면, 웅크리기 모서리 보완, 모래·자갈 낙하(연쇄), 용암·물 반응(흑요석·조약돌), 용암 웅덩이·자갈 지형 (TERRAIN_VERSION 4)
- [x] Part 22. 농사와 목축: 잡초·씨앗, 괭이·경작지(수분), 밀 성장·수확·빵, 가위로 양털 깎기 (TERRAIN_VERSION 5)
- [x] Part 23. 심층 광물·방어구·활: 다이아몬드 광석·도구(등급 4), 방어구 4칸(양털·철·다이아몬드), 부싯돌·활·화살 (TERRAIN_VERSION 그대로 5)
- [x] Part 24. 지하 돌방(이끼 낀 조약돌)·전리품 상자(처음 열거나 부술 때 채움) (TERRAIN_VERSION 그대로 5)
- [x] 마무리: 몹 대기음·잔잔한 BGM(Web Audio 합성), 비저장(새로고침 = 새 월드, 설정만 저장), 픽셀 GUI 개편(하단 HUD 아이콘·2×2/3×3 제작 격자·제작법 책·타이틀 화면)

## 규칙
- 장르(복셀 샌드박스) 메커니즘은 참고하되, 특정 상용 게임의 이름·텍스처·캐릭터·로고·소리·HUD 그림은 쓰지 않는다. 그림·소리는 직접 만든다.

## 모듈 지도 (src/)
- 흐름: main.js(입력·루프·재시작) / config.js(상수·블록·아이템·제작법·전리품 표) / state.js(바뀌는 값) / storage.js(설정만 저장)
- 월드: terrain.js(지형·광석·나무·돌방) → world.js(청크·블록 변경) ← chunk-data.js · chunk-mesher.js · block-atlas.js · lighting.js · coords.js
- 블록 반응: fluids.js(물·용암) · falling-blocks.js(모래·자갈) · farming.js(밭·밀)
- 플레이어: player.js · physics.js · interaction.js(조준·채굴·우클릭) · hand.js · survival.js(배고픔·음식·침대) · armor.js · bow.js · projectiles.js
- 아이템: items.js · inventory.js · inventory-screen.js(창·제작 격자·제작법 책) · crafting.js(격자 맞추기) · containers.js(상자·화로·돌방 전리품) · drops.js
- 생물: entity.js(좀비·파편) · animals.js(양) · charger.js(돌진꾼) · mob-movement.js
- 화면·소리: ui.js(HUD 아이콘·메뉴) · debug-screen.js(F3) · scene.js · clouds.js · sound.js(효과음) · mob-sounds.js(몹 대기음) · music.js(BGM)

## 구조 메모
- 진입점은 src/main.js. 공유 자원(블록 모양·재질, 파편 재질)은 dispose 하지 않는다 (공유라서).
- 몹(좀비·양·돌진꾼) 재질은 몹마다 따로 만들고(피격 점멸용) 제거할 때 dispose 한다. 화살·떨어지는 블록은 공유 재질이라 dispose 하지 않는다.
- 지형 모양은 terrain.js, 좌표 변환은 coords.js. 블록은 정수 좌표가 가운데다 (칸 x 는 x-0.5 ~ x+0.5).
- 저장: 웹 플래시 게임처럼 월드 진행(블록 변경·인벤토리·체력·배고픔·방어구·상자·점수·위치)은 메모리(state)에만 있고 새로고침하면 무작위 시드의 새 월드로 시작한다. localStorage 에는 설정(voxelWorld:settings:v1: 감도·렌더 거리·효과음·BGM)만 저장한다. 예전 월드 저장 키(v1·v2)는 처음 불러올 때 지운다 (v2 안의 설정은 한 번 옮김). 그래서 TERRAIN_VERSION·저장 마이그레이션은 없앴다.
- 아이템: 블록(BLOCK_TYPES)은 그대로 아이템이고, 재료·도구는 ITEM_TYPES. 제작법은 RECIPES (개수만 맞으면 됨, 배치 모양 없음).
- 제작 격자(state.craftingGrid, 9칸): 인벤토리는 2×2, 제작대는 3×3. 재료 1개 = 1칸으로 보고 종류별 "칸 수" 가 ingredients 와 같으면 맞는다 (crafting.findGridRecipes). 곡괭이·도끼처럼 재료가 같은 제작법은 결과 칸 아래 '바꾸기' 버튼으로 고른다. 창을 닫으면(E·ESC·초기화) 격자 재료는 인벤토리로 돌아가고(내구도 유지, 자리가 없으면 발밑), 죽으면 다른 아이템과 함께 떨어진다. 창에서 우클릭 = 집은 칸에서 1개만 놓기.
- GUI: style.css 의 자체 팔레트(--vw-*)와 입체 테두리(볼록 = 창·버튼, 오목 = 칸). HUD 아이콘(하트·방패·빵)·화로 불꽃·화살표·로고 블록은 assets/ui/ 16×16. 아이콘 줄은 빈 그림 위에 찬 그림을 0·50·100% 폭으로 얹어 반 칸을 보인다. 높이 640px 이하 화면에서는 창의 칸을 줄인다 (핫바는 그대로).
- 메뉴 버튼에 포커스가 남으면 게임 중 스페이스가 그 버튼을 누른다 (BGM 이 저절로 꺼지던 원인). ui.hideMenu 가 포커스를 놓는다.
- 청크 블록은 chunk.blockIds (Uint8Array, [y][z][x]) 에 번호로 담는다. 번호 ↔ 종류는 chunk-data.js 의 BLOCK_TYPE_BY_ID. 블록 종류가 254개를 넘으면 Uint16Array 로 바꾼다 (255 는 chunk-mesher.js 가 월드 바닥 아래 표시로 쓴다).
- 청크 메시는 chunk-mesher.js 가 만든다 (단단한 블록 1개 + 풀 1개 + 물 1개, 텍스처는 block-atlas.js 한 장). 손·떨어진 아이템은 예전처럼 getBlockMaterials 의 6면 재질을 쓴다.
- 새 블록을 추가하면 BLOCK_TYPES 에 top/side/bottom 그림만 넣으면 아틀라스에 자동으로 들어간다.
- 빛은 lighting.js 가 메시를 만들 때마다 주변 8청크까지 영역 배열로 복사해 계산한다 (빛은 15칸 안에 꺼지므로 정확). 메셔도 이 영역 배열을 읽는다.
- 블록을 바꾸면 그 청크(+면이 닿는 옆 청크)는 바로, 나머지 주변 청크는 remeshQueue 로 다음 프레임들에 다시 그린다 (빛이 15칸 퍼지므로).
- 청크 재질의 빛 반영은 world.js 의 addLightLevelsToMaterial (three 셰이더의 #include <aomap_fragment> 앞에 끼워 넣음). three 버전을 올리면 확인한다.
- 빛 단계는 청크 재질(블록·풀)만 받는다. 몹·떨어진 아이템·화살·손은 받지 않는다 (동굴에서도 밝게 보임).
- 철 주괴는 화로에서만 만든다 (제작법에서 뺐다). 화로·상자 내용물은 state.containers (키 "x,y,z"), 침대 부활 지점은 state.spawnPoint.
- 흐르는 물은 블록 종류 water_flow_1~7 로 담는다 (fluids.js). 바뀐 칸 둘레만 다시 계산하므로 지형 생성 때 만든 물은 근처를 건드리기 전까지 흐르지 않는다.
- 물이 흘러 바뀐 블록은 world.setFluidBlock 으로 쓴다 (바로 다시 그리지 않고 줄 세움).
- 몹 이동 판단(턱 점프·벽/낭떠러지 우회·물·용암 부력)은 mob-movement.js 하나를 좀비·양·돌진꾼이 같이 쓴다. 우회 방향은 격자 축으로 정해 몹에 저장한다 (좌우 진동 방지).
- 양은 animals.js. 저장하지 않고, 처치해도 점수가 오르지 않는다. 침대는 양털 3 + 널빤지 3.
- 소리: 효과음은 sound.playSound(name, { volumeScale }). 몹 대기음은 mob-sounds.js (MOB_SOUND_DISTANCE 안, 거리 비례 음량, 전역 쿨타임, 쿨타임 중이면 미루지 않고 건너뜀). BGM 은 music.js: AudioContext 가 running 일 때만 시계를 진행해(첫 클릭 전·탭 숨김 중에는 음표를 쌓지 않음) 선율 + 15~25초 휴지기. 탭이 숨으면 main.js 가 sound.setAudioPaused 로 오디오 시계를 멈춘다. BGM 은 일시정지 메뉴에서도 이어지고, 몹 대기음은 월드가 멈추면 멈춘다. settings.isMusicOn (ESC 메뉴 토글).
- F3 디버그 화면은 debug-screen.js. 빛 단계는 청크에 저장되지 않아 world.getLightLevelsAt 이 그 청크 둘레를 다시 계산한다 (1초마다). renderer.info 는 render 마다 새로 세므로 월드를 그린 직후·손을 그리기 전에 읽는다.
- 모래·자갈 낙하는 falling-blocks.js (BLOCK_TYPES 의 hasGravity). world.writeBlock 이 바뀐 칸과 위 칸을 검사 줄에 세워 연쇄 낙하가 된다. 낙하·착지는 setBlockQueued(다시 그리기 줄 세움)로 쓴다. 낙하 메시는 공유 모양·공유 블록 재질이라 dispose 하지 않는다. 아래 블록부터 움직여야 기둥이 겹쳐 착지하지 않는다.
- 유체는 물·용암 두 종류 (BLOCK_TYPES 의 fluidKind, chunk-data.js 의 FLUID_KIND_BY_ID). fluids.js 가 종류마다 대기 줄·흐름 주기를 따로 두고, 이 종류와 상관없는 칸은 칸 수 제한에 세지 않는다 (느린 용암 줄이 밀리지 않게). 물-용암 반응은 "물과 맞닿은 용암 칸" 을 매 프레임 검사해 양방향 모두 잡는다.
- isWaterBlock 은 물만, isLavaBlock 은 용암만 참이다. 용암은 불투명 버퍼에 낮아진 모양으로 그린다 (자기 칸 빛 15를 받게). 몹 화상은 physics.updateLavaBurn (진입 즉시 + 간격마다 true).
- 농사는 farming.js. 경작지·작물은 플레이어가 만든 블록이라 따로 목록을 두지 않고 state.changedBlocks 를 FARM_TICK_SECONDS 마다 훑는다. 밀 단계는 블록 종류 wheat_0~3 (물 흐름 단계와 같은 방식). 받침을 잃은 풀·작물, 위가 막힌 경작지는 world.writeBlock 이 줄 세운 칸을 다음 프레임에 검사한다.
- 잡초·작물은 shape 'cross' (X자 판 두 장). 청크마다 풀 메시를 따로 두고 DoubleSide + alphaTest 재질로 그린다. 아틀라스는 cross 그림만 투명 배경을 살린다. 몸이 통과하고(isPassable), 아이템이 아니다(isBlockOnly). 생물 조준은 풀을 지나쳐 찾는다 (raycastBlocks 의 skipsPlants).
- 양은 hasWool·woolRegrowTimerSec 을 가진다. 털을 깎으면 등 위 털 뭉치(woolTuftMesh)를 숨기고 털 색 재질(woolMaterial, 양마다 따로)을 맨살 색으로 바꾼다.
- 다이아몬드 광석은 terrain.getStoneOrOre 에서 석탄·철 확률 구간 "뒤" 구간을 쓴다. 기존 광석·자갈 자리가 그대로가 되도록 확률 구간 순서를 지킨다 (월드를 저장하지 않게 된 뒤로는 지형을 바꿔도 버전 관리가 필요 없다).
- 방어구는 armor.js, 입은 4칸은 state.armor. 아이템 정의는 config.js 의 ARMOR_PIECES × ARMOR_MATERIALS 로 자동 생성되고 ITEM_TYPES 의 armor 필드를 가진다. 내구도는 도구·방어구 모두 items.getMaxDurability 로 읽는다.
- damagePlayer(amount, { isArmorApplied }) : 기본값 true (몬스터·낙하·용암). 굶주림만 false. 경감되는 피해일 때만 방어구가 1씩 닳고 0 이면 그 칸을 비운다.
- 활은 bow.js (state.bowCharge), 화살은 projectiles.js (state.arrows, 저장하지 않음). 화살 충돌은 이전→새 위치 선분으로 본다 (블록: raycastBlocks, 몹: Raycaster far = 선분 길이). 화살 모양·재질은 공유라 dispose 하지 않는다. 당기기 취소는 칸 바꾸기(main.js), 화면 열기(inventory-screen.js), 포인터 잠금 해제(main.js) 세 곳에서 한다.
- 지하 돌방은 terrain.addChunkDungeon (나무 다음, 플레이어 변경 적용 전). 방은 청크 안에만 놓아 옆 청크와 상관없이 만들어진다. 벽·바닥·천장은 원래 단단한 칸만 바꾸고 동굴과 만난 칸은 뚫린 채 둔다 (상자 바로 아래 칸만은 반드시 채움).
- 돌방 상자 = changedBlocks 에 기록이 없는 상자. containers.prepareNaturalChest 가 처음 열거나 부수기 직전에 전리품(DUNGEON_LOOT_TABLE, 좌표+시드 난수)을 채우고 changedBlocks·containers 에 바로 등록한다 (다시 채워지지 않게).
- 돌진꾼은 charger.js. 모드 chase → windup → charge → (stunned | recover) → chase. 저장하지 않는다. '동굴' 판정은 자연 지형 높이(getTerrainHeight) 기준이라 지은 집 안은 동굴이 아니다. 낮에 동굴 밖에 있으면 사라진다.
- getBodyBlockRange·steerAroundObstacles·getZombieMeshes·getAnimalMeshes·getChargerMeshes 는 공용 객체/배열을 돌려준다 (받은 자리에서 바로 쓰고 보관하지 않는다).
