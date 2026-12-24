type Reply = { status?: number; body?: unknown };
type Route = (init: RequestInit | undefined, url: string) => Reply | Promise<Reply>;

/**
 * Replaces `global.fetch` with routes keyed by `"METHOD /path"`. Unmatched requests fail the test with a 404 body.
 * Returns the jest mock so a test can inspect calls.
 */
export function mockFetch(routes: Record<string, Route | Reply>) {
  const mock = jest.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const method = (init?.method ?? "GET").toUpperCase();
    const path = url.replace(/^https?:\/\/[^/]+/, "").split("?")[0];
    const route = routes[`${method} ${path}`];
    const reply = typeof route === "function" ? await route(init, url) : (route ?? { status: 404, body: { error: `No mock for ${method} ${path}` } });
    const status = reply.status ?? 200;
    return {
      ok: status >= 200 && status < 300,
      status,
      json: async () => reply.body ?? {},
    } as Response;
  });
  global.fetch = mock as unknown as typeof fetch;
  return mock;
}

/** The parsed JSON body of the first call that matches `method`. */
export function requestJson(mock: jest.Mock, method: string): unknown {
  const call = mock.mock.calls.find(([, init]) => (init?.method ?? "GET").toUpperCase() === method);
  return call ? JSON.parse(call[1].body as string) : undefined;
}
