/**
 * Estimate server clock from one RTT sample:
 * offset = serverDate - (localSend + localRecv) / 2
 * serverNow ≈ Date.now() + offset
 */
export function computeClockOffset(
  localSend: number,
  localRecv: number,
  serverNow: number,
): number {
  return serverNow - (localSend + localRecv) / 2;
}

export function serverNowFromOffset(offset: number): number {
  return Date.now() + offset;
}
