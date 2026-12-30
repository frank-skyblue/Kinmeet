import { describe, expect, it } from 'vitest';
import { avatarCrop } from '../avatarCrop';

describe('avatarCrop', () => {
  it('fills the circle using the shorter oriented dimension', () => {
    expect(avatarCrop({ width: 800, height: 1200 })).toEqual({ x: 0, y: 200, size: 800 });
    expect(avatarCrop({ width: 1200, height: 800 })).toEqual({ x: 200, y: 0, size: 800 });
  });

  it('rounds once and clamps the entire square inside the image at either edge', () => {
    const image = { width: 601, height: 403 };
    expect(avatarCrop(image, 2, -10, 900)).toEqual({ x: 0, y: 201, size: 202 });
    expect(avatarCrop(image, 2, 900, -10)).toEqual({ x: 399, y: 0, size: 202 });
  });
});
