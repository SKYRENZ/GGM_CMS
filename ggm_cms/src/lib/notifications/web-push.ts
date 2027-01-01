import crypto from "node:crypto";

export interface PushSubscriptionKeys {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface WebPushPayload {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

function toBase64Url(buf: Buffer): string {
  return buf
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

function fromBase64Url(str: string): Buffer {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64");
}

function signVapidJwt(
  audience: string,
  subject: string,
  publicKeyB64Url: string,
  privateKeyB64Url: string
): string {
  const header = toBase64Url(
    Buffer.from(JSON.stringify({ typ: "JWT", alg: "ES256" }))
  );
  const exp = Math.floor(Date.now() / 1000) + 12 * 3600;
  const payload = toBase64Url(
    Buffer.from(JSON.stringify({ aud: audience, exp, sub: subject }))
  );
  const unsigned = `${header}.${payload}`;

  const pubBytes = fromBase64Url(publicKeyB64Url);
  const privBytes = fromBase64Url(privateKeyB64Url);
  const x = toBase64Url(pubBytes.subarray(1, 33));
  const y = toBase64Url(pubBytes.subarray(33, 65));
  const d = toBase64Url(privBytes);

  const keyObject = crypto.createPrivateKey({
    key: { kty: "EC", crv: "P-256", x, y, d },
    format: "jwk",
  });

  const sig = crypto.sign("sha256", Buffer.from(unsigned), {
    key: keyObject,
    dsaEncoding: "ieee-p1363",
  });

  return `${unsigned}.${toBase64Url(sig)}`;
}

/**
 * Encrypts a push payload using RFC 8291 (aes128gcm content-encoding).
 */
function encryptPayloadAes128Gcm(
  plaintext: Buffer,
  p256dhB64Url: string,
  authB64Url: string
): Buffer {
  const uaPublic = fromBase64Url(p256dhB64Url);
  const authSecret = fromBase64Url(authB64Url);

  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  const asPublic = ecdh.getPublicKey(undefined, "uncompressed");
  const sharedSecret = ecdh.computeSecret(uaPublic);

  const salt = crypto.randomBytes(16);

  // IKM = HKDF(auth_secret, shared_secret, "WebPush: info\0" || ua_public || as_public, 32)
  const keyInfo = Buffer.concat([
    Buffer.from("WebPush: info\0", "utf8"),
    uaPublic,
    asPublic,
  ]);
  const ikm = Buffer.from(
    crypto.hkdfSync("sha256", sharedSecret, authSecret, keyInfo, 32)
  );

  // CEK = HKDF(salt, IKM, "Content-Encoding: aes128gcm\0", 16)
  const cek = Buffer.from(
    crypto.hkdfSync(
      "sha256",
      ikm,
      salt,
      Buffer.from("Content-Encoding: aes128gcm\0", "utf8"),
      16
    )
  );

  // Nonce = HKDF(salt, IKM, "Content-Encoding: nonce\0", 12)
  const nonce = Buffer.from(
    crypto.hkdfSync(
      "sha256",
      ikm,
      salt,
      Buffer.from("Content-Encoding: nonce\0", "utf8"),
      12
    )
  );

  // Pad delimiter 0x02 (final record)
  const paddedPlaintext = Buffer.concat([plaintext, Buffer.from([0x02])]);
  const cipher = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const encrypted = Buffer.concat([
    cipher.update(paddedPlaintext),
    cipher.final(),
    cipher.getAuthTag(),
  ]);

  // RFC 8188 header: salt(16) || rs(4, BE) || idlen(1) || keyid(65)
  const rs = Buffer.alloc(4);
  rs.writeUInt32BE(4096, 0);
  const header = Buffer.concat([
    salt,
    rs,
    Buffer.from([asPublic.length]),
    asPublic,
  ]);

  return Buffer.concat([header, encrypted]);
}

export async function sendWebPushNotification(
  subscription: PushSubscriptionKeys,
  payload: WebPushPayload
): Promise<{ ok: boolean; status: number; expired: boolean; error?: string }> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const rawSubject = process.env.VAPID_SUBJECT?.trim() || "";
  const subject =
    rawSubject && !rawSubject.endsWith(".local")
      ? rawSubject
      : "mailto:notifications@ggmcms.org";

  if (!publicKey || !privateKey) {
    return {
      ok: false,
      status: 500,
      expired: false,
      error: "VAPID keys are not configured on the server.",
    };
  }

  const endpointUrl = new URL(subscription.endpoint);
  const audience = `${endpointUrl.protocol}//${endpointUrl.host}`;
  const jwt = signVapidJwt(audience, subject, publicKey, privateKey);

  const encryptedBody = encryptPayloadAes128Gcm(
    Buffer.from(JSON.stringify(payload), "utf8"),
    subscription.p256dh,
    subscription.auth
  );

  const response = await fetch(subscription.endpoint, {
    method: "POST",
    headers: {
      Authorization: `vapid t=${jwt}, k=${publicKey}`,
      "Content-Encoding": "aes128gcm",
      "Content-Type": "application/octet-stream",
      TTL: "86400",
      Urgency: "high",
    },
    body: new Uint8Array(encryptedBody),
  });

  const expired = response.status === 404 || response.status === 410;
  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    return {
      ok: false,
      status: response.status,
      expired,
      error: errText || `Push service returned HTTP ${response.status}`,
    };
  }

  return { ok: true, status: response.status, expired: false };
}
