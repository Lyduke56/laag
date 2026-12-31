/**
 * Allows `max` calls per `windowMs` for each key. Counts live in this process, so several servers each keep their own;
 * put a shared store or the host's own limiter in front if that matters.
 */
export function rateLimiter(max: number, windowMs: number, now = Date.now) {
  const calls = new Map<string, number[]>();
  return (key: string) => {
    const t = now(), recent = (calls.get(key) ?? []).filter(x => t - x < windowMs);
    // Forget people who have gone quiet, so the list cannot grow without end.
    if (calls.size > 5000) for (const [k, v] of calls) if (t - v[v.length - 1] >= windowMs) calls.delete(k);
    if (recent.length >= max) { calls.set(key, recent); return false; }
    calls.set(key, [...recent, t]); return true;
  };
}
