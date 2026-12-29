import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { primaryActionClass, secondaryActionClass, surfaceCardClass } from '../../constants/ui';
import type { AvatarCrop, StagedPhoto } from '../../types';
import { avatarCrop } from '../../utils/avatarCrop';

interface AvatarCropDialogProps {
  file: File;
  onConfirm: (photo: StagedPhoto) => void;
  onCancel: () => void;
}

export default function AvatarCropDialog({ file, onConfirm, onCancel }: AvatarCropDialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; y: number; crop: AvatarCrop } | null>(null);
  const [image, setImage] = useState<ImageBitmap | null>(null);
  const [crop, setCrop] = useState<AvatarCrop | null>(null);
  const [zoom, setZoom] = useState(1);
  const [failed, setFailed] = useState(false);

  useLayoutEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    let disposed = false;
    let bitmap: ImageBitmap | undefined;
    const decode = async () => {
      try {
        bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
        if (disposed) return bitmap.close();
        setImage(bitmap);
        setCrop(avatarCrop(bitmap));
      } catch {
        if (!disposed) setFailed(true);
      }
    };
    void decode();
    return () => {
      disposed = true;
      bitmap?.close();
    };
  }, [file]);

  useLayoutEffect(() => {
    const target = canvas.current;
    if (!image || !crop || !target) return;
    try {
      const context = target.getContext('2d');
      if (!context) return setFailed(true);
      const { x, y, size } = crop;
      context.clearRect(0, 0, target.width, target.height);
      context.drawImage(image, x, y, size, size, 0, 0, target.width, target.height);
    } catch {
      setFailed(true);
    }
  }, [image, crop]);

  const handleDrag = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const start = drag.current;
    if (!start || !image || !event.isPrimary) return;
    const { x, y, size } = start.crop;
    const scale = size / event.currentTarget.getBoundingClientRect().width;
    setCrop(avatarCrop(image, zoom,
      x + size / 2 - (event.clientX - start.x) * scale,
      y + size / 2 - (event.clientY - start.y) * scale,
    ));
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (!image || !crop) return;
    const dx = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    const dy = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
    if (!dx && !dy) return;
    event.preventDefault();
    const step = Math.max(1, crop.size / 50);
    setCrop(avatarCrop(image, zoom, crop.x + crop.size / 2 - dx * step, crop.y + crop.size / 2 - dy * step));
  };

  const handleZoom = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (!image || !crop) return;
    const next = event.currentTarget.valueAsNumber;
    const half = Math.floor(crop.size / 2);
    setZoom(next);
    setCrop(avatarCrop(image, next, crop.x + half, crop.y + half));
  };

  const handleConfirm = () => {
    if (failed || !canvas.current || !crop) return;
    let preview: string;
    try {
      preview = canvas.current.toDataURL();
    } catch {
      setFailed(true);
      return;
    }
    onConfirm({ file, crop, preview });
  };

  return (
    <dialog
      ref={dialog}
      aria-labelledby="crop-title"
      onCancel={onCancel}
      className={`${surfaceCardClass} m-auto w-full max-w-sm rounded-kin-xl p-6 text-foreground backdrop:bg-overlay`}
    >
      <h2 id="crop-title" className="font-montserrat text-xl font-bold">Adjust profile photo</h2>
      <p className="mt-2 text-sm text-muted">Opening your profile photo shows the entire image.</p>
      {failed ? (
        <p role="alert" className="mt-4">Could not open this photo. Please choose another image.</p>
      ) : (
        <>
          <canvas
            ref={canvas}
            width={500}
            height={500}
            tabIndex={0}
            aria-label="Position photo"
            aria-describedby="crop-help"
            className="mx-auto my-5 aspect-square w-full max-w-64 touch-none cursor-grab rounded-full bg-surface-muted focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
            onPointerDown={(event) => {
              if (!crop || !event.isPrimary || event.button !== 0) return;
              event.currentTarget.setPointerCapture(event.pointerId);
              drag.current = { x: event.clientX, y: event.clientY, crop };
            }}
            onPointerMove={handleDrag}
            onLostPointerCapture={() => { drag.current = null; }}
            onKeyDown={handleKeyDown}
          />
          <p id="crop-help" className="text-center text-sm text-muted">Drag or use arrow keys to move the photo.</p>
          <div className="mt-4 flex items-center gap-4 text-sm font-medium">
            <label htmlFor="avatar-zoom">Zoom</label>
            <input
              id="avatar-zoom"
              type="range"
              min="1"
              max="4"
              step="0.05"
              value={zoom}
              disabled={!crop}
              onChange={handleZoom}
              className="h-10 min-w-0 flex-1 cursor-pointer accent-primary"
            />
          </div>
        </>
      )}
      <div className="mt-5 flex justify-end gap-3">
        <button type="button" onClick={onCancel} className={`${secondaryActionClass} cursor-pointer rounded-kin-sm px-4 py-2.5`}>Cancel</button>
        <button type="button" disabled={failed || !crop} onClick={handleConfirm}
          className={`${primaryActionClass} cursor-pointer rounded-kin-sm px-4 py-2.5 disabled:opacity-50`}>Confirm</button>
      </div>
    </dialog>
  );
}
