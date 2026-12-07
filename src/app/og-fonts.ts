// Fonts for the share pictures (the preview a link shows in WhatsApp).
//
// The picture maker reads only .ttf files, so the app's poster fonts are kept
// here as .ttf copies in assets/og-fonts/ (all under the free SIL Open Font
// Licence; the licences sit beside them):
//   - Archivo Black and Space Mono: the Social tickets, as in the app;
//   - Anton: big titles on the Competitive pictures, as in the app;
//   - Geist: the picture maker's own default, for everything else. (Passing
//     any fonts replaces the default, so it's included by hand.)
//
// They're read from disk, never fetched: a preview has seconds to draw. If a
// file can't be read, the picture still draws, in whichever fonts did load.

import { readFile } from "node:fs/promises";
import { join } from "node:path";

type OgFont = { name: string; data: ArrayBuffer; weight: 400 | 700; style: "normal" };

const FILES: [name: string, file: string, weight: 400 | 700][] = [
  ["Geist", "Geist-Regular.ttf", 400],
  ["Archivo Black", "ArchivoBlack-Regular.ttf", 400],
  ["Space Mono", "SpaceMono-Regular.ttf", 400],
  ["Space Mono", "SpaceMono-Bold.ttf", 700],
  ["Anton", "Anton-Regular.ttf", 400],
];

let loaded: Promise<OgFont[]> | null = null;

/** Every share-picture font, read once per server. Pass as `fonts`. */
export function ogFonts(): Promise<OgFont[]> {
  loaded ??= Promise.all(
    FILES.map(async ([name, file, weight]) => {
      try {
        const buf = await readFile(join(process.cwd(), "assets", "og-fonts", file));
        return { name, data: buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer, weight, style: "normal" as const };
      } catch {
        return null;
      }
    }),
  ).then((fonts) => fonts.filter((f): f is OgFont => f !== null));
  return loaded;
}

export const OG_POSTER = "Archivo Black";
export const OG_MONO = "Space Mono";
export const OG_ANTON = "Anton";
export const OG_BODY = "Geist";
