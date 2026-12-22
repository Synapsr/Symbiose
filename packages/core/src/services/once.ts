const running = new Map<string, Promise<unknown>>();

/**
 * The same request sent again while the first still runs (a chip tapped
 * twice, an app that retries) gets the first one's answer, instead of a second
 * analysis applied over it.
 */
export function once<T>(key: string, run: () => Promise<T>): Promise<T> {
  const current = running.get(key) as Promise<T> | undefined;
  if (current) return current;
  const promise = run().finally(() => running.delete(key));
  running.set(key, promise);
  return promise;
}
