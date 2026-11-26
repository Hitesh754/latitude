import exifr from 'exifr';
import type { PotholeDetectionResult } from '../types/hazard';

export interface ProcessedRoadPhoto {
  uploadBlob: Blob;
  previewDataUrl: string;
  thumbnailDataUrl: string;
  width: number;
  height: number;
  exifGps: { lat: number; lng: number } | null;
}

function loadImageElement(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not decode selected image'));
    };
    img.src = url;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to encode image'));
      },
      'image/jpeg',
      quality
    );
  });
}

export async function processRoadPhoto(file: File): Promise<ProcessedRoadPhoto> {
  let exifGps: { lat: number; lng: number } | null = null;
  try {
    const gps = await exifr.gps(file);
    if (
      gps &&
      typeof gps.latitude === 'number' &&
      typeof gps.longitude === 'number' &&
      !Number.isNaN(gps.latitude) &&
      !Number.isNaN(gps.longitude)
    ) {
      exifGps = { lat: gps.latitude, lng: gps.longitude };
    }
  } catch {
    exifGps = null;
  }

  const img = await loadImageElement(file);
  const maxDim = 1024;
  const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
  const targetW = Math.max(1, Math.round(img.width * scale));
  const targetH = Math.max(1, Math.round(img.height * scale));

  const mainCanvas = document.createElement('canvas');
  mainCanvas.width = targetW;
  mainCanvas.height = targetH;
  const mainCtx = mainCanvas.getContext('2d')!;
  mainCtx.drawImage(img, 0, 0, targetW, targetH);

  const uploadBlob = await canvasToBlob(mainCanvas, 0.85);
  const previewDataUrl = mainCanvas.toDataURL('image/jpeg', 0.85);

  // 240px wide thumbnail for hazard detail popover
  const thumbScale = Math.min(1, 240 / targetW);
  const thumbW = Math.max(1, Math.round(targetW * thumbScale));
  const thumbH = Math.max(1, Math.round(targetH * thumbScale));
  const thumbCanvas = document.createElement('canvas');
  thumbCanvas.width = thumbW;
  thumbCanvas.height = thumbH;
  const thumbCtx = thumbCanvas.getContext('2d')!;
  thumbCtx.drawImage(mainCanvas, 0, 0, thumbW, thumbH);
  const thumbnailDataUrl = thumbCanvas.toDataURL('image/jpeg', 0.78);

  return {
    uploadBlob,
    previewDataUrl,
    thumbnailDataUrl,
    width: targetW,
    height: targetH,
    exifGps,
  };
}

export async function detectPotholeImage(
  imageBlob: Blob,
  signal?: AbortSignal
): Promise<PotholeDetectionResult> {
  const form = new FormData();
  form.append('image', imageBlob, 'road-photo.jpg');

  const res = await fetch('/api/detect-pothole', {
    method: 'POST',
    body: form,
    signal,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(text || `ML server returned HTTP ${res.status}`);
  }

  return (await res.json()) as PotholeDetectionResult;
}
