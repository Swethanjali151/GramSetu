/**
 * Compresses an uploaded image client-side using Canvas (default ~1600px max dimension,
 * ~80% JPEG quality) so rural slow-3G users transmit compact photos while preserving clarity.
 */
export async function compressImageForSlowNetwork(
  file: File,
  maxDimension = 1600,
  quality = 0.8,
): Promise<{ dataUrl: string; blob: Blob; sizeKb: number; mimeType: 'image/jpeg' }> {
  const imageUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Failed to load image for compression'));
      el.src = imageUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width, img.height));
    const targetWidth = Math.max(1, Math.round(img.width * scale));
    const targetHeight = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetWidth;
    canvas.height = targetHeight;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context unavailable');
    }
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => {
          if (b) resolve(b);
          else reject(new Error('Failed to encode compressed JPEG'));
        },
        'image/jpeg',
        quality,
      );
    });

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    return {
      dataUrl,
      blob,
      sizeKb: Math.max(1, Math.round(blob.size / 1024)),
      mimeType: 'image/jpeg',
    };
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}
