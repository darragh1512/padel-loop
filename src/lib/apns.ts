// Sending a push notification to an iPhone through Apple's push service (APNs).
// Server only: it uses Apple's private key, which must never reach a browser.
//
// Needs these settings in Vercel (Project → Settings → Environment Variables),
// all from the Apple Developer account. See docs/push-notifications-setup.md.
//   APNS_KEY       the .p8 key file's contents (starts -----BEGIN PRIVATE KEY-----)
//   APNS_KEY_ID    the key's 10-character ID
//   APNS_TEAM_ID   the developer team's 10-character ID
//   APNS_BUNDLE_ID the app's ID, ie.padelloop.app
//   APNS_ENV       "production" for App Store and TestFlight builds, "sandbox"
//                  for builds run straight from Xcode
// Until they're set, apnsConfigured() is false and nothing is sent.

import { createPrivateKey, sign } from "node:crypto";
import http2 from "node:http2";

export type PushMessage = {
  title: string;
  body: string;
  url?: string | null; // where in the app a tap should open
  badge?: number; // the number on the app icon
};

export type PushOutcome = { ok: true } | { ok: false; status: number; reason: string; tokenIsDead: boolean };

export function apnsConfigured(): boolean {
  return Boolean(process.env.APNS_KEY && process.env.APNS_KEY_ID && process.env.APNS_TEAM_ID);
}

function origin(): string {
  // APNS_ORIGIN is only for tests, to point at a stand-in.
  if (process.env.APNS_ORIGIN) return process.env.APNS_ORIGIN;
  return process.env.APNS_ENV === "sandbox" ? "https://api.sandbox.push.apple.com" : "https://api.push.apple.com";
}

// Apple wants a fresh signed token at least every hour, and no more than one
// new one every 20 minutes, so it's reused for 50 minutes.
let cached: { token: string; madeAt: number } | null = null;
export function providerToken(now = Date.now()): string {
  if (cached && now - cached.madeAt < 50 * 60 * 1000) return cached.token;
  const header = Buffer.from(JSON.stringify({ alg: "ES256", kid: process.env.APNS_KEY_ID })).toString("base64url");
  const claims = Buffer.from(JSON.stringify({ iss: process.env.APNS_TEAM_ID, iat: Math.floor(now / 1000) })).toString("base64url");
  const key = createPrivateKey((process.env.APNS_KEY ?? "").replace(/\\n/g, "\n"));
  const signature = sign("sha256", Buffer.from(`${header}.${claims}`), { key, dsaEncoding: "ieee-p1363" }).toString("base64url");
  cached = { token: `${header}.${claims}.${signature}`, madeAt: now };
  return cached.token;
}

export function payloadFor(message: PushMessage) {
  return {
    aps: {
      alert: { title: message.title, body: message.body },
      sound: "default",
      ...(message.badge != null ? { badge: message.badge } : {}),
    },
    url: message.url ?? "/notifications",
  };
}

// Sends one message to each device. One connection is used for all of them.
export async function sendToDevices(tokens: string[], message: PushMessage): Promise<Map<string, PushOutcome>> {
  const results = new Map<string, PushOutcome>();
  if (tokens.length === 0) return results;
  const client = http2.connect(origin());
  client.on("error", () => {});
  const body = JSON.stringify(payloadFor(message));
  try {
    await Promise.all(
      tokens.map(
        (token) =>
          new Promise<void>((resolve) => {
            const req = client.request({
              ":method": "POST",
              ":path": `/3/device/${token}`,
              authorization: `bearer ${providerToken()}`,
              "apns-topic": process.env.APNS_BUNDLE_ID || "ie.padelloop.app",
              "apns-push-type": "alert",
              "apns-priority": "10",
              "content-type": "application/json",
            });
            let status = 0;
            let text = "";
            req.on("response", (headers) => {
              status = Number(headers[":status"]);
            });
            req.setEncoding("utf8");
            req.on("data", (chunk) => (text += chunk));
            req.on("end", () => {
              if (status === 200) results.set(token, { ok: true });
              else {
                let reason = "Unknown";
                try {
                  reason = JSON.parse(text).reason ?? reason;
                } catch {}
                // 410 means the app was deleted; these reasons mean the code is useless.
                const tokenIsDead = status === 410 || reason === "BadDeviceToken" || reason === "Unregistered" || reason === "DeviceTokenNotForTopic";
                results.set(token, { ok: false, status, reason, tokenIsDead });
              }
              resolve();
            });
            req.on("error", (err) => {
              results.set(token, { ok: false, status: 0, reason: String(err.message), tokenIsDead: false });
              resolve();
            });
            req.setTimeout(10000, () => req.close());
            req.end(body);
          }),
      ),
    );
  } finally {
    client.close();
  }
  return results;
}
