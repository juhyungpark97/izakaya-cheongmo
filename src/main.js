import './style.css';
import { $, render } from './view.js';

let avatar = sessionStorage.getItem('avatar') || '🐱';
$('nickname').value = sessionStorage.getItem('nickname') || '';
let socket, id, state;
const form = $('join-form');

for (const icon of ['🐱','🐰','🐻','🦊','🐼','🐸','🐥','🦦','🐹','🍙','🍣','🍺']) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = icon;
  button.setAttribute('aria-pressed', avatar === icon);
  button.onclick = () => {
    $('avatars').querySelector('[aria-pressed=true]').setAttribute('aria-pressed', false);
    button.setAttribute('aria-pressed', true);
    avatar = icon;
  };
  $('avatars').append(button);
}

function send(type, payload = {}) {
  if (socket?.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type, round: state?.round, ...payload }));
  }
}

form.onsubmit = event => {
  event.preventDefault();
  const name = $('nickname').value.trim();
  if (!name) return $('nickname').focus();
  $('error').textContent = '';
  form.querySelector('.primary').disabled = true;
  const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const host = location.port === '5173' ? location.hostname + ':8787' : location.host;
  socket = new WebSocket(protocol + '//' + host);
  socket.onopen = () => send('join', { token: sessionStorage.getItem('ticket'), name, avatar });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.type === 'joined') {
      $('players').replaceChildren();
      id = message.id;
      sessionStorage.setItem('ticket', message.token);
      sessionStorage.setItem('avatar', avatar);
      sessionStorage.setItem('nickname', name);
    } else if (message.type === 'state') {
      state = message.state;
      $('lobby').hidden = true;
      $('room').hidden = false;
      render(state, id);
    } else if (message.type === 'error') $('error').textContent = message.text;
  };
  socket.onclose = () => {
    form.querySelector('.primary').disabled = false;
    $('lobby').hidden = false;
    $('room').hidden = true;
    $('error').textContent = '연결이 끊겼어요. 다시 입장해 주세요.';
  };
};

$('leave').onclick = () => {
  socket.close();
  location.reload();
};
$('floor').onclick = event => {
  const rect = $('floor').getBoundingClientRect();
  send('move', { x: (event.clientX - rect.left) / rect.width, y: (event.clientY - rect.top) / rect.height });
};
$('o').onclick = () => send('move', { x: .25, y: .62 });
$('x').onclick = () => send('move', { x: .75, y: .62 });
$('reactions').onclick = event => {
  if (event.target.matches('button')) send('reaction', { reaction: event.target.textContent });
};
$('action').onclick = () => {
  $('error').textContent = '';
  send($('action').dataset.command);
};
