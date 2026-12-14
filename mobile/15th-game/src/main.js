/**
 * main.js
 * 역할: 진입점. 입력 이벤트 연결, 시작·재시작·초기화 흐름, 게임 루프(입력 → 갱신 → 그리기).
 * 사용처: index.html 의 <script type="module" src="src/main.js">
 * NOTE: ES 모듈이라 Live Server 같은 서버로 열어야 한다 (파일 더블클릭으로는 동작하지 않음)
 */
import * as THREE from 'three';
import { CONFIG, INVENTORY_KEY_CODES } from './config.js';
import { state, resetRunState } from './state.js';
import {
  scene, camera, renderer, controls,
  updateFog, applyMouseSensitivity, updateDayNight, applyDayNightLighting, isNightTime, handleResize,
} from './scene.js';
import { updateChunks, loadAllNearbyChunks, resetWorld, setWorldSeed } from './world.js';
import { spawnPlayer, updatePlayer, updateCameraPosition, handleForwardKeyDown } from './player.js';
import { updateZombies, updateZombieSpawning, updateParticles, resetZombies, clearParticles } from './entity.js';
import { updateAnimals, updateAnimalSpawning, clearAnimals } from './animals.js';
import { handleMouseDown, handleMouseUp, updateInteraction, hideInteractionMarkers } from './interaction.js';
import { updateHand, renderHand, resizeHand } from './hand.js';
import { updateClouds } from './clouds.js';
import { updateDrops, clearDrops } from './drops.js';
import { openInventoryScreen, closeInventoryScreen, updateOpenContainerView } from './inventory-screen.js';
import { updateFurnaces } from './containers.js';
import { updateHunger } from './survival.js';
import { updateFluids, clearFluidUpdates } from './fluids.js';
import { initSound, setVolume } from './sound.js';
import { saveGame, saveGameIfDirty, markSaveDirty, loadGame, clearSave } from './storage.js';
import {
  updateHealthBar, updateHungerBar, updateScore, updateTimeDisplay, selectInventorySlot, setWaterOverlay, renderHotbar,
  showMenu, hideMenu, hideGameOver, initSettingsControls, updateSeedDisplay,
} from './ui.js';

// 시드 범위. 정수여야 저장 검증(Number.isInteger)을 통과한다
const MAX_RANDOM_SEED = 1_000_000_000;

// ===== 시작·재시작 흐름 =====
/** HUD 를 state 와 맞춘다. */
function refreshHud() {
  updateHealthBar();
  updateHungerBar();
  updateScore();
  updateTimeDisplay(isNightTime());
  selectInventorySlot(state.selectedSlotIndex);
  renderHotbar();
  setWaterOverlay(false);
}

/**
 * 새로고침 없이 한 판을 처음 상태로 되돌린다. 월드 블록·상자·설정은 유지한다.
 * @param {{isRespawn?: boolean}} options - 죽은 뒤 부활이면 시간은 그대로 흐르고,
 *        쓰러진 자리에 떨어진 아이템도 남겨 둔다 (주우러 돌아갈 수 있게)
 */
function resetGameState({ isRespawn = false } = {}) {
  closeInventoryScreen();
  resetRunState({ isRespawn });
  clearParticles();
  if (!isRespawn) clearDrops();
  spawnPlayer();
  applyDayNightLighting();
  resetZombies();
  hideGameOver();
  refreshHud();
  saveGame();
}

/**
 * R키: 저장을 지우고 월드까지 자연 상태로 되돌린다.
 */
function resetWorldAndGame() {
  clearSave();
  resetWorld();
  clearFluidUpdates();
  clearAnimals();
  state.containers.clear();
  state.spawnPoint = null;
  resetGameState();
}

/**
 * 새 월드: 무작위 시드로 전혀 다른 지형을 만든다. 지금 월드의 변경 기록은 지워진다.
 */
function createNewWorld() {
  setWorldSeed(Math.floor(Math.random() * MAX_RANDOM_SEED));
  updateSeedDisplay();
  // 구름 위치도 플레이어 근처로 다시 깐다
  resetWorldAndGame();
  updateClouds(0);
}

/**
 * E 키: 게임 중이면 인벤토리를 열고, 열려 있으면 닫고 게임으로 돌아간다.
 */
function toggleInventoryScreen() {
  if (state.isInventoryOpen) {
    closeInventoryScreen();
    startPlaying();
    return;
  }
  if (state.isPlaying && !state.isGameOver) openInventoryScreen();
}

/** 클릭 처리 안에서 불러야 오디오와 포인터 락이 허용된다. */
function startPlaying() {
  initSound();
  controls.lock();
}

// ===== 입력 연결 =====
function handleKeyDown(event) {
  if (event.code === 'KeyE' && !event.repeat) {
    toggleInventoryScreen();
    return;
  }
  // 인벤토리 화면에서 Esc: 이미 포인터 잠금은 풀려 있으므로 직접 일시정지 메뉴로 보낸다
  if (event.code === 'Escape' && state.isInventoryOpen) {
    closeInventoryScreen();
    state.isPaused = true;
    showMenu();
    return;
  }
  if (!state.isPlaying) return;
  state.pressedKeys.add(event.code);
  // 키를 누르고 있을 때 자동 반복되는 keydown 은 "두 번 누름"으로 치지 않는다
  if (event.code === 'KeyW' && !event.repeat) handleForwardKeyDown(performance.now() / 1000);
  if (event.code === 'KeyR') resetWorldAndGame();
  const slotIndex = INVENTORY_KEY_CODES.indexOf(event.code);
  if (slotIndex !== -1) {
    selectInventorySlot(slotIndex);
    // PERF: 숫자키를 연달아 눌러도 매번 저장하지 않는다
    markSaveDirty();
  }
}

/**
 * 마우스 휠로 핫바 칸을 하나씩 옮긴다 (끝에서 반대쪽 끝으로 돈다).
 */
function handleWheel(event) {
  if (!state.isPlaying || event.deltaY === 0) return;
  const slotCount = CONFIG.HOTBAR_SLOT_COUNT;
  const step = event.deltaY > 0 ? 1 : -1;
  selectInventorySlot((state.selectedSlotIndex + step + slotCount) % slotCount);
}

function bindInputEvents() {
  document.getElementById('resume-button').addEventListener('click', startPlaying);
  document.getElementById('restart-button').addEventListener('click', () => {
    resetGameState({ isRespawn: true });
    startPlaying();
  });

  controls.addEventListener('lock', () => {
    state.isPlaying = true;
    state.isPaused = false;
    hideMenu();
  });
  controls.addEventListener('unlock', () => {
    state.isPlaying = false;
    // 잠금이 풀린 동안 뗀 키·버튼은 up 이벤트가 오지 않아 계속 눌린 것으로 남는다
    state.pressedKeys.clear();
    state.isLeftMouseDown = false;
    state.isSprinting = false;
    hideInteractionMarkers();
    saveGame();
    // 인벤토리를 열려고 잠금을 푼 경우는 일시정지가 아니다
    if (state.isGameOver || state.isInventoryOpen) return;
    state.isPaused = true;
    showMenu();
  });

  document.getElementById('new-world-button').addEventListener('click', createNewWorld);
  // 잠금을 푼 직후 바로 다시 잠그면 브라우저가 거절한다. 그때는 메뉴를 보여 클릭으로 돌아오게 한다
  document.addEventListener('pointerlockerror', () => {
    if (state.isPlaying || state.isGameOver) return;
    state.isPaused = true;
    showMenu();
  });

  document.addEventListener('keydown', handleKeyDown);
  document.addEventListener('keyup', (event) => state.pressedKeys.delete(event.code));
  document.addEventListener('mousedown', handleMouseDown);
  document.addEventListener('mouseup', handleMouseUp);
  document.addEventListener('wheel', handleWheel);
  document.addEventListener('contextmenu', (event) => event.preventDefault());
  window.addEventListener('resize', () => {
    handleResize();
    resizeHand();
  });
  // 탭을 닫거나 다른 곳으로 이동할 때 마지막 위치를 남긴다
  window.addEventListener('pagehide', saveGame);
  // 모바일·탭 전환은 pagehide 없이 그대로 종료될 수 있어, 숨겨지는 순간 대기 중인 저장을 마친다
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveGameIfDirty();
  });

  initSettingsControls({
    onSensitivityChange: () => { applyMouseSensitivity(); saveGame(); },
    onRenderDistanceChange: () => { updateFog(); updateChunks(0); saveGame(); },
    onVolumeChange: (volume) => { setVolume(volume); saveGame(); },
  });
}

// ===== 게임 루프 =====
const clock = new THREE.Clock();

/**
 * 위치·체력은 SAVE_INTERVAL_SECONDS 마다, 블록 변경 등 저장 대기 표시는 SAVE_DEBOUNCE_SECONDS 마다 저장한다.
 * PERF: 저장 한 번이 수십 ms 일 수 있어 변경마다가 아니라 주기마다 한 번으로 묶는다
 */
function updateAutosave(dt) {
  state.autosaveTimerSec += dt;
  state.saveFlushTimerSec += dt;
  if (state.autosaveTimerSec >= CONFIG.SAVE_INTERVAL_SECONDS) {
    state.autosaveTimerSec = 0;
    state.saveFlushTimerSec = 0;
    saveGame();
    return;
  }
  if (state.saveFlushTimerSec < CONFIG.SAVE_DEBOUNCE_SECONDS) return;
  state.saveFlushTimerSec = 0;
  saveGameIfDirty();
}

function updateGame(dt) {
  updateDayNight(dt);
  updateTimeDisplay(isNightTime());
  updatePlayer(dt);
  updateHunger(dt);
  updateInteraction(dt);
  updateHand(dt);
  updateClouds(dt);
  updateZombies(dt);
  updateZombieSpawning(dt);
  updateAnimals(dt);
  updateAnimalSpawning(dt);
  updateParticles(dt);
  updateDrops(dt);
  updateFurnaces(dt);
  updateFluids(dt);
  updateOpenContainerView();
  updateAutosave(dt);
  // 인벤토리를 연 채 좀비에게 죽으면 게임 오버 화면이 가려지지 않게 닫는다
  if (state.isGameOver) closeInventoryScreen();
}

function animate() {
  requestAnimationFrame(animate);
  const dt = Math.min(clock.getDelta(), CONFIG.MAX_DELTA_SEC);

  // 청크는 일시정지 중에도 갱신한다: 메뉴에서 렌더 거리를 바꾸면 바로 보이게
  updateChunks(CONFIG.CHUNK_BUILD_BUDGET_MS);
  // 인벤토리를 열어도 세상은 멈추지 않는다 (장르 관례). 일시정지 메뉴에서만 멈춘다
  const isWorldRunning = state.isPlaying || state.isInventoryOpen;
  if (isWorldRunning && !state.isGameOver) updateGame(dt);
  renderer.render(scene, camera);
  renderHand();
}

// ===== 시작 =====
function initGame() {
  const hasSavedPosition = loadGame();
  // 저장에 시드가 있으면 그 시드의 지형으로 다시 만든다 (청크를 만들기 전에 해야 한다)
  setWorldSeed(state.worldSeed);
  updateSeedDisplay();
  applyMouseSensitivity();
  updateFog();
  applyDayNightLighting();

  if (hasSavedPosition) {
    loadAllNearbyChunks();
    updateCameraPosition();
  } else {
    spawnPlayer();
  }
  resetZombies();
  // 시작 메뉴 뒤로도 구름이 보이도록 한 번 깔아 둔다
  updateClouds(0);
  bindInputEvents();
  refreshHud();
  showMenu();
  animate();
}

initGame();
