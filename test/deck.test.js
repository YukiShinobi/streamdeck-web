import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createDeckServer } from '../src/server.js';

test('button presses reach a connected agent and disconnect is reflected in health', { timeout: 5000 }, async () => {
  const server = createDeckServer().listen(0, '127.0.0.1');
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 3000);
  try {
    const buttons = await fetch(base + '/api/buttons').then(r => r.json());
    assert.ok(buttons.some(b => b.id === 'mute'));
    const stream = await fetch(base + '/events', { signal: abort.signal });
    const reader = stream.body.getReader();
    const decoder = new TextDecoder();
    let packet = '';
    while (!packet.includes('\n\n')) {
      const { done, value } = await reader.read();
      assert.equal(done, false, 'stream closed before event');
      packet += decoder.decode(value, { stream: true });
    }
    assert.match(packet, /: connected/);
    assert.equal((await fetch(base + '/health').then(r => r.json())).connectedAgents, 1);
    assert.equal((await fetch(base + '/api/press/unknown', { method: 'POST' })).status, 404);
    const response = await fetch(base + '/api/press/mute', { method: 'POST' });
    assert.equal(response.status, 202);
    const { event } = await response.json();
    packet = '';
    while (!packet.includes('\n\n')) {
      const { done, value } = await reader.read();
      assert.equal(done, false, 'stream closed before event');
      packet += decoder.decode(value, { stream: true });
    }
    assert.deepEqual(JSON.parse(packet.slice(6).trim()), event);
    assert.equal(event.action, 'audio.toggle');
    await reader.cancel();
    for (let i = 0; i < 50; i++) {
      if ((await fetch(base + '/health').then(r => r.json())).connectedAgents === 0) break;
      await new Promise(resolve => setTimeout(resolve, 20));
    }
    assert.equal((await fetch(base + '/health').then(r => r.json())).connectedAgents, 0);
  } finally {
    clearTimeout(timeout);
    abort.abort();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
