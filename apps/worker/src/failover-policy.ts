export interface RankedSource<T = unknown> {
  priority: number;
  source: T;
}
export function failoverDue(
  now: number,
  badSince: number | undefined,
  afterSeconds: number,
  lastSwitchAt: number,
  cooldownSeconds: number,
) {
  return (
    badSince !== undefined &&
    now - badSince >= afterSeconds * 1000 &&
    now - lastSwitchAt >= cooldownSeconds * 1000
  );
}
export function backupCandidates<T extends RankedSource>(
  sources: T[],
  currentPriority: number,
): T[] {
  return sources
    .filter((source) => source.priority > currentPriority)
    .sort((a, b) => a.priority - b.priority);
}
