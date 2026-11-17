import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dispatch } from '../worker.mjs';

const res = (status) => ({ status });
test('dispara con el token y el workflow correctos', async () => {
  let call;
  const r = await dispatch({ GITHUB_DISPATCH_TOKEN: 'x' }, { fetchImpl: async (url, opts) => { call = { url, opts }; return res(204); }, wait: async () => {} });
  assert.equal(r.dispatched, true);
  assert.match(call.url, /catalogo-tiendas-hn\/actions\/workflows\/actualizar\.yml\/dispatches$/);
  assert.equal(JSON.parse(call.opts.body).ref, 'main');
});
test('reintenta un 502 y no reintenta un 401', async () => {
  let n = 0;
  const ok = await dispatch({ GITHUB_DISPATCH_TOKEN: 'x' }, { fetchImpl: async () => res(++n === 1 ? 502 : 204), wait: async () => {} });
  assert.equal(ok.attempt, 2);
  n = 0;
  await assert.rejects(dispatch({ GITHUB_DISPATCH_TOKEN: 'x' }, { fetchImpl: async () => { n++; return res(401); }, wait: async () => {} }), /401/);
  assert.equal(n, 1);
});
test('sin token no dispara', async () => {
  await assert.rejects(dispatch({}, { fetchImpl: async () => res(204) }), /TOKEN/);
});
