export const $ = id => document.getElementById(id);

function element(tag, text) {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

function walkTo(node, x, y) {
  const target = { left: x * 100 + '%', top: y * 100 + '%' };
  const key = x + ',' + y;
  // Other players' updates must not restart a walk already in progress.
  if (node.dataset.destination === key) return;
  const floor = node.offsetParent;
  const animate = floor && node.dataset.destination;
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

function drawResults({ results, total }, id, host) {
  const mine = results.find(p => p.id === id);
  const winners = results.filter(p => p.rank === 1);
  $('winner').textContent = winners.length === 1
    ? winners[0].name + '님이 1등이에요!' : winners.length + '명이 공동 1등이에요!';
  $('mine').textContent = host ? results.length + '명 참여 · 총 ' + total + '문제' : mine ? '내 순위 ' + mine.rank + '위 · ' + total + '문제 중 ' + mine.score + '개 정답' : '다음 판부터 함께해요!';
  $('ranking').replaceChildren(...results.map(p => {
    const row = element('li', '');
    row.classList.toggle('mine', p.id === id);
    row.append(element('b', p.rank + '위'), element('span', p.avatar + ' ' + p.name + (p.id === id ? ' (나)' : '')), element('strong', p.score + '점'));
    return row;
  }));
}

let countdown;
function updateClock(state) {
  clearInterval(countdown);
  const paused = state.remaining !== null;
  const until = performance.now() + (state.deadline - state.now);
  function draw() {
    const seconds = Math.max(0, Math.ceil((paused ? state.remaining : until - performance.now()) / 1000));
    $('clock').textContent = (paused ? 'Ⅱ ' : '') + seconds + '초';
    $('clock').classList.toggle('urgent', !paused && seconds <= 3);
    if (!seconds) clearInterval(countdown);
  }
  if (!paused) countdown = setInterval(draw, 100);
  draw();
}

export function render(state, id, host) {
  const { phase, number, total, players, counts, title, reveal, hosts } = state;
  const me = players.find(p => p.id === id);
  const lobby = phase === 'lobby';
  const finished = phase === 'results';
  const active = !lobby && !finished;
  const paused = state.remaining !== null;
  const last = number === total;
  $('people').textContent = players.length + '명 · ' + (host ? '진행자' : '참가자');
  $('hall').hidden = !lobby;
  $('quiz').hidden = !active;
  $('results').hidden = !finished;
  $('action').hidden = !host || active;
  $('action').disabled = lobby && !players.length;
  $('action').dataset.command = lobby ? 'start' : 'restart';
  $('action').textContent = lobby ? '퀴즈 시작하기 →' : '다음 판 대기실 열기';
  $('controls').hidden = !host || !active;
  $('waiting').hidden = false;
  clearInterval(countdown);
  if (lobby) {
    $('welcome').textContent = players.length ? players.length + '명이 모였어요' : '친구들을 초대해 주세요';
    $('instructions').textContent = '시간 안에 O 또는 X로 이동하면 투표 완료! 정답마다 1점이에요.';
    $('guests').replaceChildren(...players.map(p => element('span', p.avatar + ' ' + p.name + (p.id === id ? ' (나)' : ''))));
    $('invite').hidden = !host;
    $('waiting').textContent = host ? '모두 입장하면 시작해 주세요.' : hosts ? '진행자가 시작하면 첫 문제가 열려요.' : '진행자가 입장하기를 기다리고 있어요.';
    return;
  }
  if (finished) {
    $('waiting').textContent = host ? '다음 판을 열면 현재 순위가 초기화돼요.' : '퀴즈가 끝났어요. 함께해 주셔서 고마워요!';
    return drawResults(state, id, host);
  }

  updateClock(state);
  const next = !reveal ? '정답 공개' : last ? '최종 순위' : '다음 질문';
  $('pause').textContent = paused ? '계속 진행' : '일시정지';
  $('advance').textContent = '바로 ' + next;
  $('advance').disabled = paused;
  $('waiting').textContent = paused ? '잠시 쉬는 중이에요. 진행자가 다시 시작할 수 있어요.' : '시간이 끝나면 자동으로 ' + next + ' 화면으로 넘어가요.';
  $('number').textContent = '질문 ' + number + ' / ' + total;
  $('score').textContent = host ? (counts.O + counts.X) + '표' : '내 점수 ' + me.score + '점';
  $('progress').max = total;
  $('progress').value = number;
  $('question').textContent = title;
  const feedback = host ? '' : me.vote === reveal?.answer ? ' · +1점' : me.vote ? ' · 오답' : ' · 미응답';
  $('hint').textContent = reveal
    ? '정답 ' + reveal.answer + feedback + ' · ' + reveal.detail
    : host ? '참가자들이 답을 고르고 있어요.' : me.vote ? '내 선택은 ' + me.vote : '원하는 구역을 눌러 투표해 주세요';
  $('floor').classList.toggle('locked', host || paused || !!reveal);
  document.querySelector('.votes').hidden = host;
  document.querySelector('.extras').hidden = host || paused;
  for (const key of ['o', 'x']) {
    const vote = key.toUpperCase();
    $('count-' + key).textContent = counts[vote] + '명';
    $(key).setAttribute('aria-pressed', me?.vote === vote);
    $(key).disabled = paused || !!reveal;
    $(key).classList.toggle('correct', reveal?.answer === vote);
  }
  drawPlayers(players, id);
}
