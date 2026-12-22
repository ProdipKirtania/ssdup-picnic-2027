import crypto from "crypto";

function getQrSigningSecret(): string {
  return (
    process.env.TICKET_QR_HMAC_SECRET?.trim() ||
    process.env.ADMIN_SESSION_SECRET?.trim() ||
    "ssdup-2027-qr-master-hmac-fallback"
  );
}

/**
 * Derives a deterministic, unguessable, versioned QR secret for any canonical
 * ticket slot (SSDUP-0001 .. SSDUP-0500) so pre-printed A4 QR stickers and
 * subsequent online/offline sales share the exact same QR identity across reprints.
 * Re-generating QR rotates keyVersion (v1 -> v2), revoking the old sticker.
 */
export function deriveUnifiedSlotQrToken(
  eventId: string,
  ticketCode: string,
  keyVersion = 1
): string {
  const mac = crypto
    .createHmac("sha256", getQrSigningSecret())
    .update(`${eventId}:${ticketCode}:v${keyVersion}`)
    .digest("base64url");
  return `SSDP27.${mac.slice(0, 32)}`;
}

export function hashQrToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}
