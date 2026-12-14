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
- [ ] Part 20. 생물과 몹: 평화 동물, 몹 종류 확대, 길찾기 개선

## 규칙
- 장르(복셀 샌드박스) 메커니즘은 참고하되, 특정 상용 게임의 이름·텍스처·캐릭터·로고·소리·HUD 그림은 쓰지 않는다. 그림·소리는 직접 만든다.

## 구조 메모
- 진입점은 src/main.js. 공유 자원(블록 모양·재질, 파편 재질)은 dispose 하지 않는다 (공유라서).
- 좀비 재질은 좀비마다 따로 만들고(피격 점멸용) 제거할 때 dispose 한다.
- 지형 모양은 terrain.js, 좌표 변환은 coords.js. 지형 생성 방식을 바꾸면 storage.js 의 TERRAIN_VERSION 을 올린다 (예전 저장의 블록 변경이 엉뚱한 곳에 놓이지 않게).
- 아이템: 블록(BLOCK_TYPES)은 그대로 아이템이고, 재료·도구는 ITEM_TYPES. 제작법은 RECIPES (개수만 맞으면 됨, 배치 모양 없음).
- 떨어진 아이템은 저장하지 않는다.
- 청크 블록은 chunk.blockIds (Uint8Array, [y][z][x]) 에 번호로 담는다. 번호 ↔ 종류는 chunk-data.js 의 BLOCK_TYPE_BY_ID. 블록 종류가 254개를 넘으면 Uint16Array 로 바꾼다 (255 는 chunk-mesher.js 가 월드 바닥 아래 표시로 쓴다).
- 청크 메시는 chunk-mesher.js 가 만든다 (단단한 블록 1개 + 물 1개, 텍스처는 block-atlas.js 한 장). 손·떨어진 아이템은 예전처럼 getBlockMaterials 의 6면 재질을 쓴다.
- 새 블록을 추가하면 BLOCK_TYPES 에 top/side/bottom 그림만 넣으면 아틀라스에 자동으로 들어간다.
- 빛은 lighting.js 가 메시를 만들 때마다 주변 8청크까지 영역 배열로 복사해 계산한다 (빛은 15칸 안에 꺼지므로 정확). 메셔도 이 영역 배열을 읽는다.
- 블록을 바꾸면 그 청크(+면이 닿는 옆 청크)는 바로, 나머지 주변 청크는 remeshQueue 로 다음 프레임들에 다시 그린다 (빛이 15칸 퍼지므로).
- 청크 재질의 빛 반영은 world.js 의 addLightLevelsToMaterial (three 셰이더의 #include <aomap_fragment> 앞에 끼워 넣음). three 버전을 올리면 확인한다.
- 좀비·떨어진 아이템·손은 빛 단계를 받지 않는다 (동굴에서도 밝게 보임).
- 철 주괴는 화로에서만 만든다 (제작법에서 뺐다). 화로·상자 내용물과 침대 부활 지점, 배고픔은 저장된다 (상자는 state.containers, 키 "x,y,z").
- 흐르는 물은 블록 종류 water_flow_1~7 로 담는다 (fluids.js). 바뀐 칸 둘레만 다시 계산하므로 지형 생성 때 만든 물은 근처를 건드리기 전까지 흐르지 않는다.
- 물이 흘러 바뀐 블록은 world.setFluidBlock 으로 쓴다 (바로 저장·다시 그리지 않고 줄 세움).
- 몹 이동 판단(턱 점프·벽/낭떠러지 우회·물 부력)은 mob-movement.js 하나를 좀비·양이 같이 쓴다. 우회 방향은 격자 축으로 정해 몹에 저장한다 (좌우 진동 방지).
- 양은 animals.js. 저장하지 않고, 처치해도 점수가 오르지 않는다. 침대는 양털 3 + 널빤지 3.
- 블록 변경은 바로 저장하지 않는다: markSaveDirty 로 표시하고 main.js 가 SAVE_DEBOUNCE_SECONDS 마다, 그리고 ESC·pagehide·탭 숨김(visibilitychange) 때 저장한다. clearSave 는 대기 표시도 지운다.
- getBodyBlockRange·steerAroundObstacles·getZombieMeshes·getAnimalMeshes 는 공용 객체/배열을 돌려준다 (받은 자리에서 바로 쓰고 보관하지 않는다).
