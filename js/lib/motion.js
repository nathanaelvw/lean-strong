/**
 * Motion preference (Me → Motion), rendered by the server as <html data-motion>:
 *   full    → animate even when the device asks for reduced motion (default)
 *   system  → follow prefers-reduced-motion
 *   reduced → still images, no decorative motion
 * The CSS mirrors this with :root[data-motion] selectors (base.css, animations.css).
 */
export function resolveReducedMotion(preference, deviceReduces) {
    if (preference === 'reduced') return true;
    if (preference === 'system') return Boolean(deviceReduces);
    return false;
}

export function reducedMotion() {
    const preference = globalThis.document?.documentElement?.dataset.motion ?? 'full';
    const device = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    return resolveReducedMotion(preference, device);
}
