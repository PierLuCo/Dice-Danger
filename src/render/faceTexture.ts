/**
 * Texture delle facce generate da canvas.
 *
 * Nessun asset esterno da scaricare: il glifo e il numero sono disegnati a
 * runtime e messi in cache. Il 3D riceve `faceIndex` e mostra — non sa nulla
 * di gioco (regola 9).
 */
import { CanvasTexture, LinearFilter, SRGBColorSpace } from 'three';
import type { Face, FaceIndex } from '../core/types';
import { FACE_COLOR } from './palette';

const cache = new Map<string, CanvasTexture>();
const SIZE = 256;

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

export function faceTexture(face: Face, index: FaceIndex): CanvasTexture {
  const key = `${face.id}|${face.value}|${face.rider?.kind ?? ''}${face.rider?.value ?? ''}|${face.targets ?? ''}|${index}`;
  const hit = cache.get(key);
  if (hit) return hit;

  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const g = canvas.getContext('2d')!;
  const tint = FACE_COLOR[face.kind];

  // avorio del dado, con un bordo scuro che stacca in prospettiva
  g.fillStyle = '#efe6d5';
  g.fillRect(0, 0, SIZE, SIZE);
  g.fillStyle = 'rgba(0,0,0,0.08)';
  g.fillRect(0, 0, SIZE, SIZE);

  // pastiglia colorata: il colore è l'informazione a distanza
  g.fillStyle = tint;
  roundRect(g, 26, 26, SIZE - 52, SIZE - 52, 34);
  g.fill();
  g.strokeStyle = 'rgba(0,0,0,0.35)';
  g.lineWidth = 6;
  g.stroke();

  // glifo
  g.fillStyle = face.kind === 'catalyst' || face.kind === 'wild' ? '#2b2118' : '#f5efe2';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const hasValue = face.value > 0 && face.kind !== 'empty';
  g.font = `${hasValue ? 96 : 128}px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",serif`;
  g.fillText(face.glyph, SIZE / 2, hasValue ? SIZE / 2 - 22 : SIZE / 2);

  if (hasValue) {
    g.font = 'bold 88px ui-monospace, Menlo, Consolas, monospace';
    g.fillText(String(face.value), SIZE / 2, SIZE / 2 + 56);
  }

  // indice della faccia: la posizione è pubblica e conta
  g.fillStyle = 'rgba(43,33,24,0.55)';
  g.font = 'bold 30px ui-monospace, Menlo, Consolas, monospace';
  g.fillText(String(index), 48, 48);

  // rider e bersagli multipli
  if (face.rider) {
    g.fillStyle = 'rgba(43,33,24,0.8)';
    g.font = 'bold 34px ui-monospace, Menlo, Consolas, monospace';
    g.fillText(`+${face.rider.value}`, SIZE - 52, SIZE - 46);
  }
  if (face.targets && face.targets !== 1) {
    g.fillStyle = 'rgba(43,33,24,0.8)';
    g.font = 'bold 32px ui-monospace, Menlo, Consolas, monospace';
    g.fillText(face.targets === 'all' ? '∀' : '×2', SIZE - 52, 48);
  }

  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.minFilter = LinearFilter;
  tex.magFilter = LinearFilter;
  tex.anisotropy = 4;
  cache.set(key, tex);
  return tex;
}

export function clearFaceTextureCache(): void {
  for (const tex of cache.values()) tex.dispose();
  cache.clear();
}
