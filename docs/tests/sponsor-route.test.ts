// The sponsor route examples pass on how long to wait: the SDK reads it into `retryAfterMs`.
import { afterEach, expect, spyOn, test } from 'bun:test';
import { forward } from '../snippets/server/sponsor-route';

const fetched = spyOn(globalThis, 'fetch');
afterEach(() => {
  fetched.mockReset();
});

test('a refusal keeps its status, its code and its retry-after', async () => {
  fetched.mockResolvedValue(
    Response.json({ error: 'FUNDING_CAP' }, { status: 429, headers: { 'retry-after': '1800', 'x-other': 'no' } }),
  );
  const answer = await forward('0x1', ['0x2']);
  expect(answer.status).toBe(429);
  expect(answer.headers.get('retry-after')).toBe('1800');
  expect(answer.headers.get('x-other')).toBeNull();
  expect(await answer.json()).toEqual({ error: 'FUNDING_CAP' });
});

test('an answer without retry-after gets none', async () => {
  fetched.mockResolvedValue(Response.json({ transaction_hash: '0x3' }));
  expect((await forward('0x1', ['0x2'])).headers.has('retry-after')).toBe(false);
});
