import React, { useEffect, useRef, useState } from 'react';

/**
 * Lightweight, zero-dependency Canvas-based image cropper for profile photos.
 * Supports zoom, drag-to-reposition, and exports a 512x512 cropped JPEG Blob.
 * Falls back to onConfirmOriginalUrl() if the external image blocks CORS canvas export.
 */
export default function ImageCropperModal({
  imageSrc,
  fileName = 'profile-photo.jpg',
  isSubmitting = false,
  onCancel,
  onConfirmBlob,
  onConfirmOriginalUrl,
}) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [imgLoaded, setImgLoaded] = useState(false);
  const [imgError, setImgError] = useState('');
  const imgRef = useRef(null);

  useEffect(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setImgLoaded(false);
    setImgError('');
  }, [imageSrc]);

  const handlePointerDown = (e) => {
    e.preventDefault();
    setDragging(true);
    setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
  };

  const handlePointerMove = (e) => {
    if (!dragging) return;
    setOffset({
      x: Math.max(-140, Math.min(140, e.clientX - dragStart.x)),
      y: Math.max(-140, Math.min(140, e.clientY - dragStart.y)),
    });
  };

  const handlePointerUp = () => {
    setDragging(false);
  };

  const handleSave = () => {
    const img = imgRef.current;
    if (!img || !imgLoaded) return;

    try {
      const size = 512;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, size, size);

      const previewBox = 240;
      const scaleFactor = size / previewBox;
      const baseScale = Math.max(previewBox / img.naturalWidth, previewBox / img.naturalHeight);
      const drawWidth = img.naturalWidth * baseScale * zoom * scaleFactor;
      const drawHeight = img.naturalHeight * baseScale * zoom * scaleFactor;
      const drawX = (size - drawWidth) / 2 + offset.x * scaleFactor;
      const drawY = (size - drawHeight) / 2 + offset.y * scaleFactor;

      ctx.drawImage(img, drawX, drawY, drawWidth, drawHeight);

      canvas.toBlob(
        (blob) => {
          if (blob) {
            const safeName = fileName.replace(/\.[^.]+$/, '') + '.jpg';
            const file = new File([blob], safeName, { type: 'image/jpeg' });
            onConfirmBlob(file);
          } else if (onConfirmOriginalUrl) {
            onConfirmOriginalUrl();
          }
        },
        'image/jpeg',
        0.9
      );
    } catch {
      // Cross-origin image without CORS headers: fall back to backend URL import
      if (onConfirmOriginalUrl) {
        onConfirmOriginalUrl();
      }
    }
  };

  return (
    <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-xs font-semibold text-gray-900">Adjust &amp; crop profile photo</p>
        <span className="text-[11px] text-gray-500">Drag to reposition · Use slider to zoom</span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-4">
        <div
          className="relative w-60 h-60 rounded-xl overflow-hidden border-2 border-gray-300 bg-gray-900 cursor-grab active:cursor-grabbing select-none shrink-0"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        >
          <img
            ref={imgRef}
            src={imageSrc}
            alt="Crop preview"
            crossOrigin={imageSrc?.startsWith('http') ? 'anonymous' : undefined}
            onLoad={() => {
              setImgLoaded(true);
              setImgError('');
            }}
            onError={() => {
              setImgLoaded(false);
              setImgError('Could not load image preview. You can still try saving via secure backend import.');
            }}
            draggable={false}
            className="absolute top-1/2 left-1/2 max-w-none pointer-events-none"
            style={{
              transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) scale(${zoom})`,
              minWidth: '100%',
              minHeight: '100%',
              objectFit: 'cover',
            }}
          />
          <div className="pointer-events-none absolute inset-0 rounded-full border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
        </div>

        <div className="flex-1 w-full space-y-3">
          <div>
            <label className="block text-xs font-medium text-gray-700 mb-1">
              Zoom ({zoom.toFixed(1)}x)
            </label>
            <input
              type="range"
              min="1"
              max="3"
              step="0.05"
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="w-full accent-blue-600"
            />
          </div>

          {imgError && <p className="text-xs text-amber-700">{imgError}</p>}

          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              disabled={isSubmitting || (!imgLoaded && !onConfirmOriginalUrl)}
              onClick={handleSave}
              className="theme-btn-primary text-white font-medium px-4 py-1.5 rounded-lg text-xs disabled:opacity-50"
            >
              {isSubmitting ? 'Saving...' : 'Save photo'}
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={() => {
                setZoom(1);
                setOffset({ x: 0, y: 0 });
              }}
              className="px-3 py-1.5 border border-gray-200 bg-white hover:bg-gray-50 rounded-lg text-xs font-medium text-gray-700"
            >
              Reset
            </button>
            <button
              type="button"
              disabled={isSubmitting}
              onClick={onCancel}
              className="px-3 py-1.5 border border-gray-200 bg-white hover:bg-gray-50 rounded-lg text-xs font-medium text-gray-700"
            >
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
