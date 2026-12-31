// When an AI service is busy, waiting a moment often solves it.

/** How long to wait before each new try, in milliseconds. */
const waits = [1_500, 4_000];
/** A try shorter than this is not worth starting. */
const shortest = 4_000;
/** After a time-out, a new try needs at least this long to make a difference. */
const afterTimeout = 25_000;

/**
 * How long to wait before asking the same service again, or null to give up:
 * only when it was busy (429, 5xx), could not be reached or took too long.
 * With another service in reserve, one new try is enough.
 */
export function waitToRetry(
  error: unknown,
  tried: number,
  left: number,
  hasReserve: boolean,
): number | null {
  if (tried >= (hasReserve ? 1 : waits.length)) return null;
  const wait = waits[tried];
  if (error instanceof Error && error.name === "TimeoutError")
    return left >= wait + afterTimeout ? wait : null;
  const busy =
    error instanceof TypeError ||
    (error instanceof Error && /^upstream (429|5\d\d)$/.test(error.message));
  return busy && left >= wait + shortest ? wait : null;
}
