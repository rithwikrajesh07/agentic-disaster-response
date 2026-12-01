export interface ResizedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  mimeType: "image/jpeg";
}

/**
 * Resize and compress an image File/Blob or URL in the browser to max ~1600px JPEG
 * so uploads stay well below Vercel's 4.5 MB request body limit.
 */
export async function resizeImageToJpeg(
  source: Blob | string,
  maxDim = 1600,
  quality = 0.85
): Promise<ResizedImageResult> {
  const img = new Image();
  img.crossOrigin = "anonymous";

  const objectUrl = typeof source === "string" ? source : URL.createObjectURL(source);

  try {
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("Failed to load image for resizing."));
      img.src = objectUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const width = Math.max(1, Math.round(img.naturalWidth * scale));
    const height = Math.max(1, Math.round(img.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");

    ctx.drawImage(img, 0, 0, width, height);
    const dataUrl = canvas.toDataURL("image/jpeg", quality);

    return {
      dataUrl,
      width,
      height,
      mimeType: "image/jpeg",
    };
  } finally {
    if (typeof source !== "string") {
      URL.revokeObjectURL(objectUrl);
    }
  }
}
