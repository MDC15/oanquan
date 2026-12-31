import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from './roomManager';

test('room create, join, authoritative move validation, and rematch flow', () => {
  let fakeNow = 1000;
  const rm = new RoomManager({ now: () => fakeNow, turnDurationMs: 10000 });

  const host = rm.createRoom('Minh');
  assert.equal(host.seat, 0);
  assert.equal(host.room.status, 'waiting');
  assert.equal(host.room.code.length, 4);

  const guestJoin = rm.joinRoom(host.room.code, 'Lan');
  assert.equal(guestJoin.ok, true);
  if (!guestJoin.ok) return;
  assert.equal(guestJoin.seat, 1);
  assert.equal(guestJoin.room.status, 'playing');

  // Guest cannot move during host's turn
  const illegal = rm.submitMove(guestJoin.token, 6, 1);
  assert.equal(illegal.ok, false);
  if (!illegal.ok) assert.equal(illegal.code, 'NOT_YOUR_TURN');

  // Host plays pit 0 going right (+1)
  const move1 = rm.submitMove(host.token, 0, 1);
  assert.equal(move1.ok, true);
  if (!move1.ok) return;
  assert.equal(move1.seq, 1);
  assert.equal(move1.room.state.turn, 1);

  // Host cannot move twice in a row
  const doubleMove = rm.submitMove(host.token, 1, 1);
  assert.equal(doubleMove.ok, false);

  // Disconnect & reconnect with token restores seat and connection flag
  rm.markDisconnected(guestJoin.token);
  const rejoin = rm.joinRoom(host.room.code, 'Lan', guestJoin.token);
  assert.equal(rejoin.ok, true);
  if (!rejoin.ok) return;
  assert.equal(rejoin.isReconnect, true);
  assert.equal(rejoin.seat, 1);
  assert.equal(rejoin.room.players.find((p) => p.seat === 1)?.connected, true);

  // Rematch requires both votes and swaps starting player
  const v0 = rm.voteRematch(host.token);
  assert.equal(v0.ok, true);
  if (v0.ok) assert.equal(v0.restarted, false);

  const v1 = rm.voteRematch(guestJoin.token);
  assert.equal(v1.ok, true);
  if (v1.ok) {
    assert.equal(v1.restarted, true);
    assert.equal(v1.room.state.turn, 1);
  }
});

test('quickmatch pairs two waiting players cleanly', () => {
  const rm = new RoomManager();
  const q1 = rm.enqueueQuickMatch('tok-1', 'An');
  assert.equal(q1.matched, false);
  assert.equal(rm.getQueueLength(), 1);

  const q2 = rm.enqueueQuickMatch('tok-2', 'Bình');
  assert.equal(q2.matched, true);
  if (!q2.matched) return;
  assert.equal(q2.room.status, 'playing');
  assert.equal(q2.room.players.length, 2);
  assert.equal(rm.getQueueLength(), 0);
});

test('turn timeout auto-plays a valid move and broadcasts event', () => {
  let fakeNow = 5000;
  const rm = new RoomManager({ now: () => fakeNow, turnDurationMs: 1000 });
  const host = rm.createRoom('An');
  rm.joinRoom(host.room.code, 'Bình');

  // Before deadline -> no events
  fakeNow = 5500;
  assert.equal(rm.tick().length, 0);

  // After deadline -> server auto-plays turn 0 and switches to turn 1
  fakeNow = 6500;
  const events = rm.tick();
  assert.equal(events.length, 1);
  assert.equal(events[0].message.type, 'move:applied');
  if (events[0].message.type === 'move:applied') {
    assert.equal(events[0].message.room.state.turn, 1);
  }
});
