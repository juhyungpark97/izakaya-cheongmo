export const $ = id => document.getElementById(id);

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

const motion = $('motion');
function setWalking(enabled) {
  motion.setAttribute('aria-pressed', String(enabled));
  motion.textContent = enabled ? '걷기 켜짐' : '걷기 꺼짐';
  if (!enabled) {
    $('players').getAnimations({ subtree: true }).forEach(animation => animation.cancel());
  }
}

setWalking(localStorage.getItem('walking') !== 'off');
motion.onclick = () => {
  const enabled = motion.getAttribute('aria-pressed') !== 'true';
  setWalking(enabled);
  localStorage.setItem('walking', enabled ? 'on' : 'off');
};

function walkTo(node, x, y) {
  const target = { left: x * 100 + '%', top: y * 100 + '%' };
  const key = x + ',' + y;
  // Other players' updates must not restart a walk already in progress.
  if (node.dataset.destination === key) return;
  const floor = node.offsetParent;
  const animate = floor && node.dataset.destination && motion.getAttribute('aria-pressed') === 'true';
  node.dataset.destination = key;

  // Sample the current position before cancelling a previous walk.
  const fromX = node.offsetLeft;
  const fromY = node.offsetTop;
  node.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
  Object.assign(node.style, target);
  if (!animate) return;

  const dx = x * floor.clientWidth - fromX;
  const dy = y * floor.clientHeight - fromY;
  const distance = Math.hypot(dx, dy);
  if (distance < 2) return;
  const duration = Math.min(1550, 340 + distance * 3.6);
  const strides = Math.max(1, Math.round(duration / 320));
  const lean = 6 * dx / distance;

  node.animate([{ left: fromX + 'px', top: fromY + 'px' }, target], {
    duration, easing: 'cubic-bezier(.25,.1,.65,1)'
  });
  node.firstElementChild.animate([
    { transform: 'none' },
    { transform: 'translateY(-6px) rotate(' + (lean - 10) + 'deg)' },
    { transform: 'scale(1.05,.94)' },
    { transform: 'translateY(-6px) rotate(' + (lean + 10) + 'deg)' },
    { transform: 'none' }
  ], { duration: duration / strides, iterations: strides });
}

function drawPlayers(players, id) {
  const seen = new Set();
  const groups = new Map();
  for (const p of players) {
    const key = p.x + ',' + p.y;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(p);
  }
  for (const p of players) {
    seen.add(p.id);
    let node = $(p.id);
    if (!node) {
      node = element('div', '');
      node.id = p.id;
      node.className = 'player';
      node.append(element('span', p.avatar), element('small', p.name), element('i', ''));
      $('players').append(node);
    }
    node.classList.toggle('me', p.id === id);
    node.lastChild.textContent = p.reaction || '';
    const group = groups.get(p.x + ',' + p.y);
    let { x, y } = p;
    if (group.length > 1) {
      const i = group.indexOf(p);
      const cols = Math.min(group.length, p.vote ? 2 : 4);
      const rows = Math.ceil(group.length / cols);
      const center = p.vote ? (p.vote === 'O' ? .25 : .75) : .5;
      x = center + (i % cols - (cols - 1) / 2) * .22;
      y = .61 + (Math.floor(i / cols) - (rows - 1) / 2) * Math.min(.28, .53 / (rows - 1));
    }
    walkTo(node, x, y);
  }
  for (const node of [...$('players').children]) if (!seen.has(node.id)) node.remove();
}

function drawResults({ results, total }, id) {
  const mine = results.find(p => p.id === id);
  const winners = results.filter(p => p.rank === 1);
  $('winner').textContent = winners.length === 1
    ? winners[0].name + '님이 1등이에요!' : winners.length + '명이 공동 1등이에요!';
  $('mine').textContent = mine ? '내 순위 ' + mine.rank + '위 · ' + total + '문제 중 ' + mine.score + '개 정답' : '다음 판부터 함께해요!';
  $('ranking').replaceChildren(...results.map(p => {
    const row = element('li', '');
    row.classList.toggle('mine', p.id === id);
    row.append(element('b', p.rank + '위'), element('span', p.avatar + ' ' + p.name + (p.id === id ? ' (나)' : '')), element('strong', p.score + '점'));
    return row;
  }));
}

export function render(state, id) {
  const { phase, number, total, players, counts, title, reveal, host } = state;
  const me = players.find(p => p.id === id);
  const finished = phase === 'results';
  const last = number === total;
  $('people').textContent = players.length + '명 · ' + (host === id ? '진행자' : '참가자');
  $('quiz').hidden = finished;
  $('results').hidden = !finished;
  $('action').hidden = host !== id;
  $('waiting').hidden = host === id;
  const [command, label, wait] = {
    voting: ['reveal', '정답 공개하기', '정답 공개'],
    revealed: ['next', last ? '최종 순위 보기' : '다음 질문으로 →', last ? '최종 순위' : '다음 질문'],
    results: ['restart', '한 판 더 하기', '새 게임']
  }[phase];
  $('action').dataset.command = command;
  $('action').textContent = label;
  $('waiting').textContent = `진행자 ${players.find(p => p.id === host).name}님 · ${wait} 대기 중`;
  if (finished) return drawResults(state, id);

  $('number').textContent = '질문 ' + number + ' / ' + total;
  $('score').textContent = '내 점수 ' + me.score + '점';
  $('progress').max = total;
  $('progress').value = number;
  $('question').textContent = title;
  $('hint').textContent = reveal
    ? (me.vote === reveal.answer ? '정답 ' + reveal.answer + ' · +1점' : '정답은 ' + reveal.answer) + ' · ' + reveal.detail
    : me.vote ? '내 선택은 ' + me.vote + ' · 공개 전까지 바꿀 수 있어요' : '원하는 구역을 눌러 투표해 주세요';
  $('floor').classList.toggle('locked', !!reveal);
  for (const key of ['o', 'x']) {
    const vote = key.toUpperCase();
    $('count-' + key).textContent = counts[vote] + '명';
    $(key).setAttribute('aria-pressed', me.vote === vote);
    $(key).disabled = !!reveal;
    $(key).classList.toggle('correct', reveal?.answer === vote);
  }
  drawPlayers(players, id);
}
