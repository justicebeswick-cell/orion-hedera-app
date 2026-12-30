const inflight = new Map<string, Promise<Response>>();

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function retryable(status: number) {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

/** Shared GET with in-flight coalescing and backoff on rate limits or brief outages. */
export async function mirrorFetch(
  url: string,
  init?: RequestInit,
  attempts = 3,
): Promise<Response> {
  const key = `${init?.method ?? "GET"} ${url}`;
  const pending = inflight.get(key);
  if (pending)
    return pending.then((response) =>
      typeof response.clone === "function" ? response.clone() : response,
    );

  const run = (async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        const response = await fetch(url, init);
        if (response.ok || !retryable(response.status) || attempt === attempts - 1) return response;
        lastError = new Error(`Mirror node returned ${response.status}`);
      } catch (error) {
        lastError = error;
        if (attempt === attempts - 1) throw error;
      }
      await wait(Math.min(400 * 2 ** attempt, 2400));
    }
    throw lastError instanceof Error ? lastError : new Error("Hedera unreachable");
  })();

  inflight.set(key, run);
  try {
    const response = await run;
    return typeof response.clone === "function" ? response.clone() : response;
  } finally {
    inflight.delete(key);
  }
}
