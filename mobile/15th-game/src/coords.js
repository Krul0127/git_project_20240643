/**
 * coords.js
 * 역할: 좌표 변환(월드 ↔ 블록 ↔ 청크)과 키 문자열. 좌표 변환은 이 파일의 함수로만 한다.
 */
import { CONFIG } from './config.js';

export function getBlockKey(x, y, z) {
  return `${x},${y},${z}`;
}

export function parseBlockKey(key) {
  const [x, y, z] = key.split(',').map(Number);
  return { x, y, z };
}

export function getChunkKey(chunkX, chunkZ) {
  return `${chunkX},${chunkZ}`;
}

/** 블록 b 는 b-0.5 ~ b+0.5 를 차지하므로 반올림이 곧 블록 번호다. */
export function worldToBlockCoord(value) {
  return Math.round(value);
}

/** 음수 블록도 올바른 청크로 가도록 floor 를 쓴다. (-1 → 청크 -1) */
export function blockToChunkCoord(blockCoord) {
  return Math.floor(blockCoord / CONFIG.CHUNK_SIZE);
}
