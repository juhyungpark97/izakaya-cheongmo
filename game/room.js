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
  phase = 'lobby';
  hosts = new Set();
  deadline = null;
  remaining = null;
  index = 0;
  round = 1;
  results = [];

  constructor(questions) {
    this.questions = questions;
  }

  joinHost() {
    const host = { id: randomUUID() };
    this.hosts.add(host);
    return host;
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
    if (this.hosts.delete(player)) return;
    this.online.delete(player);
    player.reaction = null;
  }

  act(player, message, reload, now = Date.now()) {
    if (message.round !== this.round) return false;
    if (this.deadline !== null && now >= this.deadline) return false;
    const { type, x, y } = message;
    if (this.hosts.has(player)) {
      if (type === 'start' && this.phase === 'lobby' && this.online.size) {
        this.questions = reload();
        this.resetPlayers();
        this.beginRound(now);
      } else if (type === 'restart' && this.phase === 'results') {
        this.resetPlayers();
        this.phase = 'lobby';
        this.round++;
      } else if (type === 'pause' && this.deadline !== null) {
        this.remaining = this.deadline - now;
        this.deadline = null;
        this.round++;
      } else if (type === 'resume' && this.remaining !== null) {
        this.deadline = now + this.remaining;
        this.remaining = null;
        this.round++;
      } else if (type === 'advance' && this.deadline !== null) {
        this.advance(now);
      } else return false;
      return true;
    }
    if (!this.online.has(player) || this.deadline === null) return false;
    if (type === 'move' && this.phase === 'voting') {
      if (![x, y].every(Number.isFinite)) return false;
      player.x = Math.max(.1, Math.min(.9, x));
      player.y = Math.max(.2, Math.min(.8, y));
      player.vote = x < .5 ? 'O' : 'X';
    } else if (type === 'reaction' && this.phase !== 'results') {
      player.reaction = String(message.reaction).slice(0, 4);
    } else return false;
    return true;
  }

  resetPlayers() {
    this.index = 0;
    this.results = [];
    for (const [token, player] of this.members) {
      if (!this.online.has(player)) this.members.delete(token);
      Object.assign(player, start, { score: 0 });
    }
  }

  beginRound(now) {
    this.round++;
    this.phase = 'voting';
    this.deadline = now + (this.questions[this.index].seconds ?? 15) * 1000;
    for (const p of this.members.values()) Object.assign(p, start);
  }

  advance(now) {
    if (this.deadline === null) return;
    if (this.phase === 'voting') {
      const question = this.questions[this.index];
      for (const p of this.members.values()) {
        if (p.vote === question.answer) p.score++;
      }
      this.phase = 'revealed';
      this.deadline = now + (question.revealSeconds ?? 6) * 1000;
      this.round++;
    } else if (this.index + 1 === this.questions.length) {
      this.results = standings([...this.members.values()]);
      this.phase = 'results';
      this.deadline = null;
      this.round++;
    } else {
      this.index++;
      this.beginRound(now);
    }
  }

  tick(now = Date.now()) {
    if (this.deadline === null || now < this.deadline) return false;
    this.advance(now);
    return true;
  }

  snapshot() {
    const { title, answer, detail } = this.questions[this.index];
    const all = [...this.members.values()];
    return {
      phase: this.phase, round: this.round, hosts: this.hosts.size,
      deadline: this.deadline, remaining: this.remaining, now: Date.now(),
      number: this.index + 1, total: this.questions.length, title: this.phase === 'lobby' ? null : title,
      reveal: this.phase === 'revealed' ? { answer, detail } : null,
      players: [...this.online], results: this.results,
      counts: { O: all.filter(p => p.vote === 'O').length, X: all.filter(p => p.vote === 'X').length }
    };
  }
}
