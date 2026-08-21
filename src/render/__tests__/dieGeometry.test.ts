import { describe, expect, it } from 'vitest';
import { Quaternion, Vector3 } from 'three';
import { FACE_INDICES, OPPOSITE_FACE } from '../../core/types';
import { MATERIAL_ORDER, faceAxis, faceUp, quaternionForFaceUp } from '../dieGeometry';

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

  it('faceUp legge la faccia in alto da un\'orientazione qualunque', () => {
    // Il tavolo legge così il risultato: nessun risultato deciso prima, solo
    // il dado che si è posato e l'asse che guarda in su.
    for (const i of FACE_INDICES) {
      const tilt = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0.3).normalize(), 0.12);
      const q = quaternionForFaceUp(i, 0.4).premultiply(tilt);
      expect(faceUp(q)).toBe(i);
    }
  });
});
