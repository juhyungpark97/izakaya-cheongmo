import './style.css';

const avatars = ['🦊', '🐰', '🐻', '🐼', '🐸', '🐱', '🍺', '🍣', '🐥', '🦦', '🐹', '🍙'];
const questions = [
  { title: '신랑은 첫 데이트 때 먼저 손을 잡았다?', answer: 'O', detail: '그날 먼저 손을 잡았던 사람은 신랑이었대요!' },
  { title: '신랑이 제일 좋아하는 안주는 치킨이다?', answer: 'X', detail: '사실 신랑은 회와 사시미를 더 좋아한대요.' },
  { title: '두 사람은 소개팅으로 처음 만났다?', answer: 'O', detail: '친구의 소개로 처음 만나게 됐어요.' },
  { title: '결혼 준비 중 신랑이 제일 먼저 고른 건 예복이다?', answer: 'X', detail: '가장 먼저 고른 건 신혼여행지였어요.' },
];
const $ = (id) => document.getElementById(id);
const avatarBox = $('avatars');
let selectedAvatar = avatars[0];
let playerId = sessionStorage.getItem('cheongmo-player') || crypto.randomUUID();
let socket;
let currentState;
let toastTimer;

avatars.forEach((avatar, index) => {
  const button = document.createElement('button');
  button.type = 'button'; button.className = `avatar${index === 0 ? ' selected' : ''}`; button.textContent = avatar;
  button.addEventListener('click', () => { selectedAvatar = avatar; document.querySelector('.avatar.selected')?.classList.remove('selected'); button.classList.add('selected'); });
  avatarBox.append(button);
});

function send(type, payload = {}) { if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify({ type, ...payload })); }
function showToast(message) { const el = $('toast'); el.textContent = message; el.classList.remove('hidden'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.add('hidden'), 1700); }
function setPlayerPosition(player) {
  const element = document.querySelector(`[data-player="${player.id}"]`);
  if (!element) return;
  element.style.left = `${player.x * 100}%`; element.style.top = `${player.y * 100}%`;
}
function render(state) {
  currentState = state;
  const count = Object.keys(state.players).length;
  $('people-count').textContent = `접속 ${count}명`;
  const question = questions[state.questionIndex % questions.length];
  $('question-number').textContent = `QUESTION ${state.questionIndex + 1} / ${questions.length}`;
  $('question').textContent = question.title;
  $('count-o').textContent = Object.values(state.players).filter((p) => p.vote === 'O').length;
  $('count-x').textContent = Object.values(state.players).filter((p) => p.vote === 'X').length;
  const wrap = $('players');
  for (const el of [...wrap.children]) if (!state.players[el.dataset.player]) el.remove();
  Object.values(state.players).forEach((player) => {
    let el = wrap.querySelector(`[data-player="${player.id}"]`);
    if (!el) { el = document.createElement('div'); el.className = 'player'; el.dataset.player = player.id; el.innerHTML = '<div class="player-face"></div><div class="player-name"></div>'; wrap.append(el); }
    el.classList.toggle('me', player.id === playerId); el.querySelector('.player-face').textContent = player.avatar; el.querySelector('.player-name').textContent = player.name; setPlayerPosition(player);
    const bubble = el.querySelector('.bubble');
    if (player.reaction) { if (!bubble) { const b = document.createElement('span'); b.className = 'bubble'; b.textContent = player.reaction; el.append(b); setTimeout(() => b.remove(), 1100); } }
  });
  if (state.reveal) { $('answer').textContent = `정답 ${state.reveal.answer} · ${state.reveal.detail}`; $('answer').classList.remove('hidden'); }
  else $('answer').classList.add('hidden');
}

$('join-form').addEventListener('submit', (event) => {
  event.preventDefault();
  const name = $('nickname').value.trim().slice(0, 12) || '게스트';
  sessionStorage.setItem('cheongmo-player', playerId);
  $('lobby').classList.add('hidden'); $('room').classList.remove('hidden');
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const realtimeHost = location.port === '5173' ? `${location.hostname}:8787` : location.host;
  socket = new WebSocket(`${protocol}//${realtimeHost}`);
  socket.addEventListener('open', () => send('join', { id: playerId, name, avatar: selectedAvatar }));
  socket.addEventListener('message', ({ data }) => { const message = JSON.parse(data); if (message.type === 'state') render(message.state); if (message.type === 'notice') showToast(message.text); });
  socket.addEventListener('close', () => showToast('연결이 끊겼어요. 새로고침해 주세요.'));
});

function move(x, y, vote) { send('move', { x, y, vote }); }
$('vote-o').addEventListener('click', () => move(.25, .53, 'O'));
$('vote-x').addEventListener('click', () => move(.75, .53, 'X'));
$('floor').addEventListener('pointerdown', (event) => {
  if (event.target.closest('.table')) return;
  const rect = $('floor').getBoundingClientRect();
  const x = Math.max(.08, Math.min(.92, (event.clientX - rect.left) / rect.width));
  const y = Math.max(.20, Math.min(.78, (event.clientY - rect.top) / rect.height));
  move(x, y, x < .5 ? 'O' : 'X');
});
document.querySelectorAll('[data-reaction]').forEach((button) => button.addEventListener('click', () => send('reaction', { reaction: button.dataset.reaction })));
$('next-question').addEventListener('click', () => send('next'));
$('reveal-answer').addEventListener('click', () => send('reveal'));
$('leave').addEventListener('click', () => { socket?.close(); location.reload(); });
