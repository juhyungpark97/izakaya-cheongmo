import { WebSocketServer } from 'ws';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, join } from 'node:path';

const PORT = Number(process.env.PORT || 8787);
const distMode = process.argv.includes('--serve-dist');
const root = resolve('dist');
const players = new Map();
let questionIndex = 0;
let reveal = null;
const questions = [
  { answer: 'O', detail: '그날 먼저 손을 잡았던 사람은 신랑이었대요!' },
  { answer: 'X', detail: '사실 신랑은 회와 사시미를 더 좋아한대요.' },
  { answer: 'O', detail: '친구의 소개로 처음 만나게 됐어요.' },
  { answer: 'X', detail: '가장 먼저 고른 건 신혼여행지였어요.' },
];
function snapshot() { return { players: Object.fromEntries(players), questionIndex, reveal }; }
function broadcast(message) { const data = JSON.stringify(message); for (const client of wss.clients) if (client.readyState === 1) client.send(data); }

const httpServer = createServer(async (req, res) => {
  if (!distMode) { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('Realtime server ready. Open the Vite URL on port 5173.'); return; }
  try {
    const path = req.url === '/' ? 'index.html' : decodeURIComponent(req.url.slice(1).split('?')[0]);
    const file = resolve(join(root, path));
    if (!file.startsWith(root)) throw new Error('invalid path');
    const body = await readFile(file);
    const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
    res.writeHead(200, { 'content-type': types[extname(file)] || 'application/octet-stream' }); res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
});
const wss = new WebSocketServer({ server: httpServer });
wss.on('connection', (socket) => {
  let id;
  socket.on('message', (raw) => {
    let message; try { message = JSON.parse(raw); } catch { return; }
    if (message.type === 'join') {
      id = String(message.id || socket._socket.remoteAddress).slice(0, 80);
      const prior = players.get(id);
      players.set(id, { id, name: String(message.name || '게스트').slice(0, 12), avatar: String(message.avatar || '🍶').slice(0, 4), x: prior?.x ?? .5, y: prior?.y ?? .53, vote: prior?.vote ?? null, reaction: null });
    } else if (message.type === 'move' && id && players.has(id)) {
      const player = players.get(id); player.x = Math.max(.03, Math.min(.97, Number(message.x) || .5)); player.y = Math.max(.15, Math.min(.85, Number(message.y) || .53)); player.vote = message.vote === 'O' || message.vote === 'X' ? message.vote : player.vote;
    } else if (message.type === 'reaction' && id && players.has(id)) {
      const player = players.get(id); player.reaction = String(message.reaction || '').slice(0, 4); broadcast({ type: 'state', state: snapshot() }); setTimeout(() => { if (players.has(id)) { players.get(id).reaction = null; broadcast({ type: 'state', state: snapshot() }); } }, 1300); return;
    } else if (message.type === 'next') {
      questionIndex = (questionIndex + 1) % questions.length; reveal = null;
      for (const player of players.values()) player.vote = null;
    } else if (message.type === 'reveal') {
      reveal = questions[questionIndex % questions.length];
    }
    broadcast({ type: 'state', state: snapshot() });
  });
  socket.on('close', () => { if (id) { players.delete(id); broadcast({ type: 'state', state: snapshot() }); } });
});
httpServer.listen(PORT, '0.0.0.0', () => console.log(`Realtime server listening on :${PORT}`));
