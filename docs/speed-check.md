# Speed check (29 November 2026)

Measured with `tests/e2e/speed.mjs` on a simulated slow phone: a weak 4G signal
(150 ms per request, 1.6 Mbit/s) and a processor slowed 4× to act like a
mid-range phone. Every screen was measured as a **first visit**, the worst case
(after that, the app's offline cache makes repeat visits much quicker).
"Usable" is when the screen's main content appears.

| Screen | Before: usable | After: usable | Before: code | After: code |
|---|---|---|---|---|
| Landing page | 2.4 s | 2.6 s | 375 KB | 264 KB |
| Log in | 0.6 s | 0.7 s | 389 KB | 249 KB |
| Shared game link | 1.4 s | 1.4 s | 470 KB | 330 KB |
| Home | 3.8 s | **2.9 s** | 530 KB | 390 KB |
| Discover | 4.4 s | **3.5 s** | 522 KB | 382 KB |
| Game page | 1.2 s | 1.2 s | 534 KB | 395 KB |
| Game chat | 3.8 s | **3.3 s** | 394 KB | 254 KB |
| Chats | 3.8 s | **2.8 s** | 530 KB | 391 KB |
| Profile | 4.4 s | **3.3 s** | 557 KB | 418 KB |

(Differences of 0.1 to 0.2 seconds are measurement noise.)

## What changed

1. **PostHog (tracking) loads after the page, not before.** It was 90 KB in
   every first download. Anything tracked in the first moments waits and is
   sent once it arrives.
2. **Sentry (error reporting) does the same.** Errors in those first moments are
   held and reported once it arrives; tested with a deliberate early error.
3. **Profile photos are shrunk on the phone before uploading**: 512 pixels on
   the longest side, as JPEG. A typical phone photo goes from several MB to well
   under 100 KB, which every list showing that player then loads. Photos
   already uploaded stay as they are until the player changes them.
4. **Photos in lists load only when scrolled into view.**

## What was already fine

- Screens ask the database for everything at once rather than one thing after
  another (Home, Chats, Profile).
- The landing page's screenshots are resized automatically for each phone.
- The iPhone launch pictures are only downloaded when someone adds the app to
  their home screen, not on normal visits.

## Worth knowing

The test build has no tracking or error-reporting keys, so the "after" numbers
show those tools not loading at all. On the live site they still load, but
after the screen is usable instead of before, so the gain there is similar.
