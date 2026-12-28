import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';

const PORT = Number(process.env.PORT ?? 9090);

const buttons = [
  { id: 'scene-game', label: 'GAME', action: 'scene', payload: { scene: 'game' } },
  { id: 'scene-chat', label: 'CHAT', action: 'scene', payload: { scene: 'chatting' } },
  { id: 'clip', label: 'CLIP', action: 'clip', payload: {} },
  { id: 'mute', label: 'MUTE', action: 'audio.toggle', payload: { channel: 'mic' } },
  { id: 'brb', label: 'BRB', action: 'scene', payload: { scene: 'brb' } },
  { id: 'marker', label: 'MARK', action: 'marker', payload: {} }
];

function json(res, status, value) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(value));
}

function html() {
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Yuki Deck</title><style>:root{font-family:Inter,system-ui;background:#050505;color:#f5f5f5}body{margin:0;min-height:100vh;background:radial-gradient(circle at top,#2a1015,transparent 40%),#050505}.wrap{max-width:780px;margin:auto;padding:30px 18px}.top{display:flex;justify-content:space-between;align-items:end;margin-bottom:25px}h1{font-size:2.3rem;margin:0}.muted{color:#8b8b91}.deck{display:grid;grid-template-columns:repeat(3,1fr);gap:14px}.key{aspect-ratio:1;border:1px solid #29292d;background:linear-gradient(145deg,#18191c,#0f1012);border-radius:20px;color:#fff;font-weight:800;font-size:1rem;box-shadow:inset 0 1px #ffffff0c,0 12px 35px #0008;touch-action:manipulation}.key:active{transform:scale(.96);background:#381319;border-color:#7a1f1f}.status{margin-top:18px;padding:12px 14px;border:1px solid #26262a;border-radius:12px;background:#101114;font-family:ui-monospace,monospace}@media(max-width:520px){.deck{grid-template-columns:repeat(2,1fr)}}
@keyframes panel-rise { from { opacity: .35; translate: 0 8px; } }

.key:focus-visible { outline: 2px solid #fca5a5; outline-offset: 3px; }
@media (prefers-reduced-motion: no-preference) {
  .key { animation: panel-rise .34s ease-out backwards; transition: transform .18s cubic-bezier(.2,.9,.3,1.4), border-color .18s, box-shadow .18s; }
  .key:nth-child(2) { animation-delay: 45ms; }
  .key:nth-child(3) { animation-delay: 90ms; }
  .key:nth-child(n+4) { animation-delay: 125ms; }
  .key:active { box-shadow: inset 0 3px 18px #0008, 0 0 20px #d1525220; }
}
@media (prefers-reduced-motion: reduce) { .key:active { transform: none; } }

.key { position:relative; isolation:isolate; overflow:hidden; cursor:pointer; }
.key::before {
  content:''; position:absolute; z-index:-1; inset:-30%; border-radius:50%;
  background:radial-gradient(circle,#de545855,transparent 70%);
  pointer-events:none; opacity:0;
}
@media (prefers-reduced-motion:no-preference) {
  .key::before { scale:1.5; transition:scale .38s ease-out, opacity .45s; }
  .key:active::before { scale:.35; opacity:1; transition:none; }
  .key:is(:hover,:focus-visible) { border-color:#9d494c; }
}
@media(max-width:380px) { .top { flex-wrap:wrap; gap:10px; } }
</style></head><body><main class="wrap"><div class="top"><div><div class="muted">YukiShinobi</div><h1>Web Deck</h1></div><div class="muted">LOCAL CONTROL SURFACE</div></div><div id="deck" class="deck"></div><div id="status" class="status" role="status">waiting for input</div></main><script>async function load(){var buttons=await fetch('/api/buttons').then(function(r){return r.json()});document.getElementById('deck').innerHTML=buttons.map(function(b){return '<button class="key" data-id="'+b.id+'">'+b.label+'</button>'}).join('');document.querySelectorAll('.key').forEach(function(btn){btn.onclick=async function(){var r=await fetch('/api/press/'+btn.dataset.id,{method:'POST'}).then(function(r){return r.json()});document.getElementById('status').textContent='sent '+r.event.action+' · '+new Date().toLocaleTimeString()}})}load();</script></body></html>`;
}

export function createDeckServer() {
  const listeners = new Set();
  function emit(event) {
    const packet = `data: ${JSON.stringify(event)}\n\n`;
    for (const res of listeners) res.write(packet);
  }
  return http.createServer((req, res) => {
    if (req.method === 'GET' && req.url === '/api/buttons') return json(res, 200, buttons);

    if (req.method === 'GET' && req.url === '/events') {
      res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache', connection: 'keep-alive' });
      res.write(': connected\n\n');
      listeners.add(res);
      res.on('close', () => listeners.delete(res));
      return;
    }

    if (req.method === 'POST' && req.url?.startsWith('/api/press/')) {
      const id = req.url.split('/').at(-1);
      const button = buttons.find(item => item.id === id);
      if (!button) return json(res, 404, { error: 'Unknown button' });
      const event = { id: randomUUID(), at: new Date().toISOString(), action: button.action, payload: button.payload };
      emit(event);
      return json(res, 202, { accepted: true, event });
    }

    if (req.method === 'GET' && req.url === '/health') return json(res, 200, { ok: true, connectedAgents: listeners.size });

    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(html());
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  createDeckServer().listen(PORT, () => console.log(`Web Deck: http://localhost:${PORT}`));
}
