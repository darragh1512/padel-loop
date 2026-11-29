// The phone's share sheet, when the browser has one. Returns true when it was
// shown (including when the person backed out of it), false when it isn't
// available so the caller can copy the link instead.
export async function nativeShareIfAvailable(data: { title: string; text: string; url: string }): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.share) return false;
  try {
    await navigator.share(data);
    return true;
  } catch (err) {
    return err instanceof Error && err.name === "AbortError";
  }
}
