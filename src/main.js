import './style.css';
import { $, render } from './view.js';

let avatar = sessionStorage.getItem('avatar') || '🐱';
$('nickname').value = sessionStorage.getItem('nickname') || '';
let socket, id, state;
const form = $('join-form');
const hostMode = location.pathname.replace(/\/$/, '') === '/host';
if (hostMode) {
  $('intro').textContent = '진행자 전용 입장';
  $('name-label').textContent = '진행자 PIN';
  Object.assign($('nickname'), { type: 'password', value: '', placeholder: '진행자 PIN 입력', maxLength: 128, autocomplete: 'off' });
  form.querySelector('fieldset').hidden = true;
  form.querySelector('.primary').textContent = '진행 화면 열기 →';
  $('note').textContent = '진행자는 투표와 순위에서 제외돼요';
  $('link').value = location.origin + '/play';
  $('link').onclick = () => $('link').select();
  $('network').textContent = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname)
    ? '이 주소는 이 PC 전용이에요. 휴대폰에는 접속 가능한 서버 주소 뒤에 /play를 붙여 공유하세요.'
    : '주소를 눌러 선택한 뒤 참가자에게 공유하세요.';
}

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
  socket.onopen = () => send('join', hostMode ? { role: 'host', pin: name } : { token: sessionStorage.getItem('ticket'), name, avatar });
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.type === 'joined') {
      $('players').replaceChildren();
      id = message.id;
      if (hostMode) {
        $('nickname').value = '';
        return;
      }
      sessionStorage.setItem('ticket', message.token);
      sessionStorage.setItem('avatar', avatar);
      sessionStorage.setItem('nickname', name);
    } else if (message.type === 'state') {
      state = message.state;
      $('lobby').hidden = true;
      $('room').hidden = false;
      $('error').textContent = '';
      render(state, id, hostMode);
    } else if (message.type === 'error') $('error').textContent = message.text;
  };
  socket.onclose = event => {
    form.querySelector('.primary').disabled = false;
    $('lobby').hidden = false;
    $('room').hidden = true;
    $('error').textContent = event.code === 4003 ? '진행자 PIN을 확인해 주세요.' : '연결이 끊겼어요. 다시 입장해 주세요.';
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


$('pause').onclick = () => send(state.remaining === null ? 'pause' : 'resume');
$('advance').onclick = () => send('advance');
