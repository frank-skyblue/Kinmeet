import type { AvatarCrop } from '../types';

/** Round once: the canvas and Cloudinary use exactly the same source pixels. */
export function avatarCrop(
  { width, height }: Pick<ImageBitmap, 'width' | 'height'>,
  zoom = 1,
  centerX = width / 2,
  centerY = height / 2,
): AvatarCrop {
  const size = Math.max(1, Math.round(Math.min(width, height) / Math.max(1, zoom)));
  const start = (center: number, extent: number) =>
    Math.max(0, Math.min(extent - size, Math.round(center - size / 2)));
  return { x: start(centerX, width), y: start(centerY, height), size };
}
