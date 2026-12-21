import { randomUUID } from 'node:crypto';

const start = { x: .5, y: .5, vote: null, reaction: null };

export function standings(players) {
  let rank;
  return players.map(({ id, name, avatar, score }) => ({ id, name, avatar, score }))
    .sort((a, b) => b.score - a.score)
    .map((player, i, sorted) => {
      if (player.score !== sorted[i - 1]?.score) rank = i + 1;
      return { ...player, rank };
    });
}

export class Room {
  members = new Map();
  online = new Set();
  phase = 'voting';
  index = 0;
  round = 1;
  results = [];

  constructor(questions) {
    this.questions = questions;
  }

  get host() {
    return this.online.values().next().value;
  }

  join({ token, name, avatar }) {
    let player = this.members.get(token);
    if (!player || this.online.has(player)) {
      token = randomUUID();
      player = {
        id: randomUUID(), name: String(name ?? '').trim().slice(0, 12) || '손님',
        avatar: String(avatar ?? '').slice(0, 4) || '🐱', score: 0, ...start
      };
      this.members.set(token, player);
    } else if (this.phase !== 'results') {
      player.name = String(name ?? '').trim().slice(0, 12) || player.name;
      player.avatar = String(avatar ?? '').slice(0, 4) || player.avatar;
    }
    this.online.add(player);
    return { token, player };
  }

  leave(player) {
    this.online.delete(player);
    player.reaction = null;
  }

  act(player, message, reload) {
    if (!this.online.has(player) || message.round !== this.round) return false;
    const { type, x, y } = message;
    if (type === 'move' && this.phase === 'voting') {
      if (![x, y].every(Number.isFinite)) return false;
      player.x = Math.max(.1, Math.min(.9, x));
      player.y = Math.max(.2, Math.min(.8, y));
      player.vote = x < .5 ? 'O' : 'X';
    } else if (type === 'reaction' && this.phase !== 'results') {
      player.reaction = String(message.reaction).slice(0, 4);
    } else if (player !== this.host) {
      return false;
    } else if (type === 'reveal' && this.phase === 'voting') {
      this.phase = 'revealed';
      for (const p of this.members.values()) {
        if (p.vote === this.questions[this.index].answer) p.score++;
      }
    } else if (type === 'next' && this.phase === 'revealed') {
      if (this.index + 1 === this.questions.length) {
        this.results = standings([...this.members.values()]);
        this.phase = 'results';
      } else {
        this.index++;
        this.beginRound();
      }
    } else if (type === 'restart' && this.phase === 'results') {
      this.questions = reload();
      this.index = 0;
      this.results = [];
      for (const [token, p] of this.members) {
        if (!this.online.has(p)) this.members.delete(token);
        p.score = 0;
      }
      this.beginRound();
    } else return false;
    return true;
  }

  beginRound() {
    this.round++;
    this.phase = 'voting';
    for (const p of this.members.values()) Object.assign(p, start);
  }

  snapshot() {
    const { title, answer, detail } = this.questions[this.index];
    const all = [...this.members.values()];
    return {
      phase: this.phase, round: this.round, host: this.host?.id,
      number: this.index + 1, total: this.questions.length, title,
      reveal: this.phase === 'revealed' ? { answer, detail } : null,
      players: [...this.online], results: this.results,
      counts: { O: all.filter(p => p.vote === 'O').length, X: all.filter(p => p.vote === 'X').length }
    };
  }
}
