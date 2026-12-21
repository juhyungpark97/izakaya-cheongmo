import { WebSocket, WebSocketServer } from 'ws';
import { randomInt } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { Room } from './game/room.js';
import { loadQuestions } from './game/questions.js';

const hostPin = process.env.HOST_PIN || String(randomInt(100000, 1000000));
if (!process.env.HOST_PIN) console.log('Host PIN:', hostPin);
const room = new Room(loadQuestions());
const root = resolve('dist');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' };

const server = createServer(async (req, res) => {
  if (!process.argv.includes('--serve-dist')) return res.end('Realtime server ready');
  try {
    const path = decodeURIComponent(req.url.split('?')[0]);
    const file = resolve(root, ['/', '/play', '/play/', '/host', '/host/'].includes(path) ? 'index.html' : '.' + path);
    if (!file.startsWith(root + sep)) throw Error('Invalid path');
    const body = await readFile(file);
    res.setHeader('Content-Type', (types[extname(file)] || 'application/octet-stream') + '; charset=utf-8');
    res.end(body);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

const sockets = new WebSocketServer({ server, maxPayload: 4096 });
let transitionTimer;
function scheduleTransition() {
  clearTimeout(transitionTimer);
  if (room.deadline === null) return;
  transitionTimer = setTimeout(() => {
    if (room.tick()) broadcast();
    else scheduleTransition();
  }, Math.max(0, room.deadline - Date.now()));
}

function broadcast() {
  scheduleTransition();
  const data = JSON.stringify({ type: 'state', state: room.snapshot() });
  for (const socket of sockets.clients) {
    if (socket.player && socket.readyState === WebSocket.OPEN) socket.send(data);
  }
}

sockets.on('connection', socket => {
  let timer;
  socket.on('error', () => socket.terminate());
  socket.on('message', raw => {
    let message;
    try { message = JSON.parse(raw); } catch { return; }
    if (!message?.type) return;
    if (room.tick()) broadcast();
    if (!socket.player) {
      if (message.type !== 'join') return;
      if (message.role === 'host' && message.pin !== hostPin) {
        socket.close(4003, 'Invalid PIN');
        return;
      }
      const { player, token } = message.role === 'host'
        ? { player: room.joinHost() }
        : room.join(message);
      socket.player = player;
      socket.send(JSON.stringify({ type: 'joined', id: player.id, token }));
    } else {
      try {
        if (!room.act(socket.player, message, loadQuestions)) return;
      } catch (error) {
        console.error(error);
        socket.send(JSON.stringify({ type: 'error', text: 'questions.json을 확인한 뒤 다시 시도해 주세요.' }));
        return;
      }
      if (message.type === 'reaction') {
        clearTimeout(timer);
        timer = setTimeout(() => {
          socket.player.reaction = null;
          broadcast();
        }, 1300);
      }
    }
    broadcast();
  });
  socket.on('close', () => {
    clearTimeout(timer);
    if (!socket.player) return;
    room.leave(socket.player);
    broadcast();
  });
});

server.listen(Number(process.env.PORT || 8787), '0.0.0.0', () => {
  console.log('Realtime server listening on', server.address().port);
});
