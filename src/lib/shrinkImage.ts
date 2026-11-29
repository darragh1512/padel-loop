// Shrinks a photo on the phone before it's uploaded. A profile photo shows at
// most 120 points wide (360 pixels on a sharp screen), but phone photos are
// often 4000 pixels and several megabytes, which every list would otherwise
// download. 512 pixels on the longest side, saved as JPEG, is plenty and is
// usually well under 100 KB.
//
// If the browser can't read the picture (some unusual formats), the original
// is returned unchanged rather than failing the upload.

const MAX_SIDE = 512;
const QUALITY = 0.85;

export async function shrinkImage(file: File): Promise<File> {
  if (typeof window === "undefined" || !file.type.startsWith("image/") || file.type === "image/gif") return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    // A white background, so see-through PNGs don't turn black as JPEGs.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close?.();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", QUALITY));
    if (!blob || blob.size >= file.size) return file; // already small: keep the original
    return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return file;
  }
}
