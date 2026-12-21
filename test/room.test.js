import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, standings } from '../game/room.js';
import { loadQuestions } from '../game/questions.js';

const item = { title: '퀴즈', answer: 'O', detail: '해설', seconds: 3, revealSeconds: 2 };
function setup(items = [item]) {
  const room = new Room(items);
  const { player, token } = room.join({ name: '치즈' });
  const host = room.joinHost();
  const act = (type, now = 0, extra = {}, who = host) =>
    room.act(who, { round: room.round, type, ...extra }, () => items, now);
  const vote = (x, now = 1) => act('move', now, { x, y: .5 }, player);
  return { room, host, player, token, act, vote };
}

test('참가자가 먼저 입장해도 진행 권한을 얻지 않고 대기실에서 문제를 볼 수 없다', () => {
  const { room, host, player, act, vote } = setup(loadQuestions());
  assert.equal(room.snapshot().title, null);
  assert.equal(act('start', 0, {}, player), false);
  assert.equal(vote(.2), false);
  assert.equal(act('start'), true);
  assert.equal(room.snapshot().reveal, null);
  assert.equal(act('move', 1, { x: .1, y: .5 }, host), false);
  assert.equal(act('advance', 1, {}, player), false);
  assert.equal(act('pause', 1, {}, player), false);
  assert.equal(room.snapshot().players.length, 1);
});

test('접속자가 없을 때 시작 금지, 잘못된 질문은 대기실에서 수정 가능', () => {
  const { room, player, host, act } = setup();
  assert.throws(() => room.act(host, { round: room.round, type: 'start' }, () => { throw Error('invalid'); }));
  assert.equal(room.phase, 'lobby');
  room.leave(player);
  assert.equal(act('start'), false);
});

test('마감 순간 투표를 거부하고 마지막 선택을 한 번만 채점한다', () => {
  const { room, act, vote, player } = setup();
  act('start');
  vote(.75);
  vote(.25, 2999);
  assert.equal(vote(.75, 3000), false);
  assert.equal(room.tick(2999), false);
  assert.equal(room.tick(3000), true);
  assert.equal(room.tick(3000), false);
  assert.equal(vote(.75, 3100), false);
  assert.equal(player.score, 1);
  assert.equal(room.snapshot().reveal.detail, '해설');
  assert.equal(room.tick(4999), false);
  room.tick(5000);
  assert.deepEqual(room.results.map(p => p.score), [1]);
  assert.equal(room.tick(9999), false);
});

test('일시정지는 남은 시간을 보존하며 투표와 해설을 모두 멈춘다', () => {
  const { room, act, vote } = setup();
  act('start');
  act('pause', 1000);
  assert.equal(room.remaining, 2000);
  assert.equal(vote(.5, 2000), false);
  assert.equal(room.tick(9000), false);
  act('resume', 9000);
  assert.equal(room.deadline, 11000);
  room.tick(11000);
  act('pause', 12000);
  act('resume', 20000);
  assert.equal(room.deadline, 21000);
});

test('진행자가 나가도 다음 질문과 최종 순위까지 자동 진행하고 복귀하면 점수를 유지한다', () => {
  const { room, act, host, player, token, vote } = setup([item, item]);
  act('start');
  vote(.2);
  room.leave(player);
  room.leave(host);
  room.tick(3000);
  room.tick(5000);
  assert.equal(room.phase, 'voting');
  assert.equal(room.index, 1);
  assert.equal(room.join({ token }).player.score, 1);
  assert.equal(player.vote, null);
  room.tick(8000);
  room.tick(10000);
  assert.equal(room.phase, 'results');
  room.join({ name: '늦은 손님' });
  assert.equal(room.results.length, 1);
  act('restart', 10100, {}, room.joinHost());
  assert.equal(room.phase, 'lobby');
  assert.equal(player.score, 0);
  assert.deepEqual(room.results, []);
});

test('공동 진행자의 중복 요청으로 단계를 건너뛰지 않는다', () => {
  const { room, act } = setup();
  act('start');
  const round = room.round;
  act('advance', 100);
  assert.equal(act('advance', 101, { round }, room.joinHost()), false);
  assert.equal(room.phase, 'revealed');
  act('advance', 120);
  assert.equal(room.phase, 'results');
});

test('공동 1위 다음은 3위', () => {
  assert.deepEqual(standings([1, 3, 0, 3].map(score => ({ score }))).map(p => p.rank), [1, 1, 3, 4]);
});
