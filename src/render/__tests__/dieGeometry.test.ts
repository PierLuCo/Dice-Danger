import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { FACE_INDICES, OPPOSITE_FACE } from '../../core/types';
import { MATERIAL_ORDER, SYMMETRIES, faceAxis, faceUp, quaternionForFaceUp, symmetryMapping } from '../dieGeometry';

describe('geometria del dado', () => {
  it('gli assi delle facce opposte sono opposti', () => {
    for (const i of FACE_INDICES) {
      const a = faceAxis(i);
      const b = faceAxis(OPPOSITE_FACE[i]);
      expect(a.clone().add(b).length()).toBeLessThan(1e-9);
    }
  });

  it('l\'ordine dei materiali copre tutte e sei le facce', () => {
    expect([...MATERIAL_ORDER].sort()).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it('quaternionForFaceUp porta davvero quella faccia in alto', () => {
    for (const i of FACE_INDICES) {
      expect(faceUp(quaternionForFaceUp(i))).toBe(i);
      expect(faceUp(quaternionForFaceUp(i, 0.25))).toBe(i);
      expect(faceUp(quaternionForFaceUp(i, -0.25))).toBe(i);
    }
  });

  it('il gruppo di simmetria del cubo ha esattamente 24 elementi', () => {
    expect(SYMMETRIES.length).toBe(24);
  });

  it('ogni simmetria manda assi di faccia in assi di faccia', () => {
    const axes = FACE_INDICES.map((i) => faceAxis(i));
    for (const q of SYMMETRIES) {
      for (const a of axes) {
        const moved = a.clone().applyQuaternion(q);
        expect(axes.some((b) => b.distanceTo(moved) < 1e-6)).toBe(true);
      }
    }
  });

  it('symmetryMapping trova sempre la rotazione che serve', () => {
    for (const wanted of FACE_INDICES) {
      for (const landed of FACE_INDICES) {
        const q = symmetryMapping(wanted, landed);
        const moved = faceAxis(wanted).applyQuaternion(q);
        expect(moved.distanceTo(faceAxis(landed))).toBeLessThan(1e-6);
      }
    }
  });

  it('applicare la simmetria a destra fa atterrare la faccia voluta', () => {
    // Simula un lancio registrato: un'orientazione finale qualunque.
    const landedRot = new Quaternion()
      .setFromAxisAngle(new Vector3(0.3, 0.8, 0.5).normalize(), 1.1)
      .normalize();
    const landedFace = faceUp(landedRot);
    for (const wanted of FACE_INDICES) {
      const q = symmetryMapping(wanted, landedFace);
      const replay = landedRot.clone().multiply(q);
      expect(faceUp(replay)).toBe(wanted);
    }
  });
});
