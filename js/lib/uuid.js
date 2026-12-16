/**
 * RFC 4122 v4 UUID. crypto.randomUUID needs a secure context (HTTPS/localhost);
 * on plain-HTTP LAN addresses fall back to crypto.getRandomValues, which works everywhere.
 */
export function uuid() {
    const c = globalThis.crypto;
    if (c?.randomUUID) {
        try {
            return c.randomUUID();
        } catch {
            /* insecure context → fall through */
        }
    }
    const bytes = new Uint8Array(16);
    if (c?.getRandomValues) c.getRandomValues(bytes);
    else for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
