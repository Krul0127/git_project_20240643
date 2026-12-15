/**
 * block-atlas.js
 * 역할: 블록 텍스처를 그림 한 장(아틀라스)에 모은다. 청크 메시는 이 한 장만 쓴다.
 * PERF: 재질이 종류마다 다르면 청크마다 재질 수만큼 그리기 호출이 생긴다.
 *       한 장에 모으면 청크 하나를 그리기 호출 한 번으로 그린다.
 */
import * as THREE from 'three';
import { BLOCK_TYPES, TEXTURE_FOLDER } from './config.js';

const TILE_SIZE_PX = 16;
// NOTE: 칸 경계에서 옆 칸 픽셀이 한 줄 비쳐 보이지 않게 UV 를 아주 살짝 안쪽으로 당긴다
const TILE_UV_INSET_RATIO = 0.001;

// X자 판(잡초·작물) 그림: 투명한 부분을 기본 색으로 메우지 않는다 (alphaTest 로 잘라 내야 뒤가 보인다)
const cutoutFileNames = new Set();
for (const info of Object.values(BLOCK_TYPES)) {
  if (info.shape === 'cross') cutoutFileNames.add(info.side);
}

/** 그림 파일 이름 → 그 그림을 처음 쓰는 블록의 기본 색. */
function collectTileColors() {
  const colorByFileName = new Map();
  for (const info of Object.values(BLOCK_TYPES)) {
    for (const fileName of [info.top, info.side, info.bottom]) {
      if (fileName && !colorByFileName.has(fileName)) colorByFileName.set(fileName, info.color);
    }
  }
  return colorByFileName;
}

const colorByFileName = collectTileColors();
const tileFileNames = [...colorByFileName.keys()];
const columnCount = Math.ceil(Math.sqrt(tileFileNames.length));
const rowCount = Math.ceil(tileFileNames.length / columnCount);

const canvas = document.createElement('canvas');
canvas.width = columnCount * TILE_SIZE_PX;
canvas.height = rowCount * TILE_SIZE_PX;
const context = canvas.getContext('2d');
context.imageSmoothingEnabled = false;

export const atlasTexture = new THREE.CanvasTexture(canvas);
// 16px 그림을 키울 때 흐려지지 않게 한다 (밉맵도 끈다: 작은 칸이 서로 섞인다)
atlasTexture.magFilter = THREE.NearestFilter;
atlasTexture.minFilter = THREE.NearestFilter;
atlasTexture.generateMipmaps = false;
atlasTexture.colorSpace = THREE.SRGBColorSpace;

const tileRectByFileName = new Map();
const imageLoader = new THREE.ImageLoader();

/**
 * 칸 하나를 준비한다: 먼저 기본 색으로 칠하고, 그림이 도착하면 덮어 그린다.
 * 이미지 로딩에 실패해도 기본 색 블록으로 보인다.
 */
function prepareTile(fileName, tileIndex) {
  const column = tileIndex % columnCount;
  const row = Math.floor(tileIndex / columnCount);
  const left = column * TILE_SIZE_PX;
  const top = row * TILE_SIZE_PX;

  context.fillStyle = `#${colorByFileName.get(fileName).toString(16).padStart(6, '0')}`;
  context.fillRect(left, top, TILE_SIZE_PX, TILE_SIZE_PX);

  // CanvasTexture 는 위아래를 뒤집어 올리므로 캔버스 위쪽이 v = 1 쪽이다
  const insetU = TILE_UV_INSET_RATIO / columnCount;
  const insetV = TILE_UV_INSET_RATIO / rowCount;
  tileRectByFileName.set(fileName, {
    u0: column / columnCount + insetU,
    u1: (column + 1) / columnCount - insetU,
    v0: 1 - (row + 1) / rowCount + insetV,
    v1: 1 - row / rowCount - insetV,
  });

  imageLoader.load(
    TEXTURE_FOLDER + fileName,
    (image) => {
      if (cutoutFileNames.has(fileName)) context.clearRect(left, top, TILE_SIZE_PX, TILE_SIZE_PX);
      context.drawImage(image, left, top, TILE_SIZE_PX, TILE_SIZE_PX);
      atlasTexture.needsUpdate = true;
    },
    undefined,
    (error) => console.warn(`텍스처를 불러오지 못해 기본 색으로 표시합니다: ${fileName}`, error)
  );
}

tileFileNames.forEach(prepareTile);
atlasTexture.needsUpdate = true;

/**
 * 그림 파일이 아틀라스에서 차지하는 UV 범위.
 * @returns {{u0:number, u1:number, v0:number, v1:number}}
 */
export function getAtlasTileRect(fileName) {
  return tileRectByFileName.get(fileName);
}
