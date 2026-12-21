import test from 'node:test';
import assert from 'node:assert/strict';
import { Room, standings } from '../game/room.js';
import { loadQuestions } from '../game/questions.js';

const question = { title: '퀴즈', answer: 'O', detail: '해설' };
function setup(questions = [question]) {
  const room = new Room(questions);
  const host = room.join({ name: '나비' });
  const guest = room.join({ name: '치즈' });
  const act = (type, extra = {}, player = host.player) =>
    room.act(player, { round: room.round, type, ...extra }, () => questions);
  return { room, host, guest, act };
}

test('편집용 질문 파일은 유효하고 공개 전에는 정답과 해설을 전송하지 않는다', () => {
  const { room } = setup(loadQuestions());
  assert.equal(room.snapshot().reveal, null);
  assert.ok(!JSON.stringify(room.snapshot()).includes('"answer"'));
});

test('진행자만 순서대로 진행하고 정답 공개 시 최종 답을 한 번만 채점한다', () => {
  const { room, host, guest, act } = setup();
  assert.equal(act('next'), false);
  assert.equal(act('reveal', {}, guest.player), false);
  act('move', { x: .8, y: .5 });
  act('move', { x: .2, y: .5 });
  assert.deepEqual(room.snapshot().counts, { O: 1, X: 0 });
  act('reveal');
  assert.equal(act('reveal'), false);
  assert.equal(act('move', { x: .8, y: .5 }), false);
  assert.equal(host.player.score, 1);
  assert.equal(guest.player.score, 0);
  assert.equal(host.player.vote, 'O');
  assert.equal(room.snapshot().reveal.detail, question.detail);
});

test('이전 문제 입력을 무시하고 마지막 문제 뒤에만 순위를 공개한다', () => {
  const { room, act } = setup([question, question]);
  act('move', { x: .1, y: .5 });
  act('reveal');
  act('next');
  assert.equal(room.phase, 'voting');
  assert.equal(room.host.vote, null);
  assert.equal(act('reveal', { round: 1 }), false);
  assert.deepEqual(room.snapshot().results, []);
  act('reveal');
  act('next');
  assert.equal(room.phase, 'results');
  assert.deepEqual(room.results.map(p => p.score), [1, 0]);
  room.join({ name: '새 손님' });
  assert.equal(room.results.length, 2);
});

test('공동 1위 다음은 3위', () => {
  assert.deepEqual(standings([1, 3, 0, 3].map(score => ({ score }))).map(p => p.rank), [1, 1, 3, 4]);
});

test('진행자가 나가면 권한을 넘기고 같은 티켓으로 복귀하면 점수를 유지한다', () => {
  const { room, host, guest, act } = setup();
  act('move', { x: .25, y: .5 });
  room.leave(host.player);
  assert.equal(room.host, guest.player);
  act('reveal', {}, guest.player);
  const returning = room.join({ token: host.token });
  assert.equal(returning.player.score, 1);
  assert.equal(room.online.size, 2);
  assert.equal(act('next'), false);
});

test('질문 로딩 오류 시 결과를 유지하고 정상 재시작하면 새 질문과 0점으로 시작한다', () => {
  const { room, act } = setup();
  act('move', { x: .25, y: .5 });
  act('reveal');
  act('next');
  const message = { type: 'restart', round: room.round };
  assert.throws(() => room.act(room.host, message, () => { throw Error('invalid'); }));
  assert.equal(room.phase, 'results');
  room.act(room.host, message, () => [{ ...question, title: '새 질문' }]);
  assert.equal(room.snapshot().title, '새 질문');
  assert.equal(room.phase, 'voting');
  assert.equal(room.host.score, 0);
  assert.equal(room.host.vote, null);
  assert.deepEqual(room.results, []);
});
