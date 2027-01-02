import test from 'node:test';
import assert from 'node:assert/strict';
import { RoomManager } from './roomManager';

test('room create, join triggers Oẳn Tù Xì, draw -> win starts match with winner first', () => {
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
  assert.equal(guestJoin.room.status, 'rps');
  assert.equal(guestJoin.room.rps?.phase, 'choosing');

  // Round 1: secret pick masks opponent until both choose
  const p0Pick1 = rm.submitRpsPick(host.token, 'rock');
  assert.equal(p0Pick1.ok, true);
  if (p0Pick1.ok) {
    assert.deepEqual(p0Pick1.room.rps?.picked, [true, false]);
    assert.equal(p0Pick1.room.rps?.lastResult, null);
  }

  // Draw on rock vs rock
  const p1Pick1 = rm.submitRpsPick(guestJoin.token, 'rock');
  assert.equal(p1Pick1.ok, true);
  if (p1Pick1.ok) {
    assert.equal(p1Pick1.room.rps?.phase, 'reveal');
    assert.equal(p1Pick1.room.rps?.lastResult?.winner, 'draw');
  }

  // Advance past draw hold -> round 2 choosing
  fakeNow += 2000;
  const drawTick = rm.tick();
  assert.equal(drawTick.length, 1);
  assert.equal(drawTick[0].message.type, 'rps:updated');
  assert.equal(rm.getRoom(host.room.code)?.rps?.round, 2);

  // Round 2: guest (seat 1) wins with paper vs rock
  rm.submitRpsPick(host.token, 'rock');
  const p1Pick2 = rm.submitRpsPick(guestJoin.token, 'paper');
  assert.equal(p1Pick2.ok, true);
  if (p1Pick2.ok) {
    assert.equal(p1Pick2.room.rps?.phase, 'done');
    assert.equal(p1Pick2.room.rps?.lastResult?.winner, 1);
  }

  // Advance past win hold -> playing with seat 1 starting first!
  fakeNow += 2500;
  const startTick = rm.tick();
  assert.equal(startTick.length, 1);
  assert.equal(startTick[0].message.type, 'room:updated');
  const activeRoom = rm.getRoom(host.room.code)!;
  assert.equal(activeRoom.status, 'playing');
  assert.equal(activeRoom.state.turn, 1);

  // Host cannot move during guest's first turn
  const illegal = rm.submitMove(host.token, 0, 1);
  assert.equal(illegal.ok, false);
  if (!illegal.ok) assert.equal(illegal.code, 'NOT_YOUR_TURN');

  // Guest plays pit 6 going right (+1)
  const move1 = rm.submitMove(guestJoin.token, 6, 1);
  assert.equal(move1.ok, true);
  if (!move1.ok) return;
  assert.equal(move1.seq, 1);
  assert.equal(move1.room.state.turn, 0);

  // Disconnect & reconnect with token restores seat and connection flag
  rm.markDisconnected(guestJoin.token);
  const rejoin = rm.joinRoom(host.room.code, 'Lan', guestJoin.token);
  assert.equal(rejoin.ok, true);
  if (!rejoin.ok) return;
  assert.equal(rejoin.isReconnect, true);
  assert.equal(rejoin.seat, 1);
  assert.equal(rejoin.room.players.find((p) => p.seat === 1)?.connected, true);

  // Rematch is rejected mid-game
  const earlyRematch = rm.voteRematch(host.token);
  assert.equal(earlyRematch.ok, false);
  if (!earlyRematch.ok) assert.equal(earlyRematch.code, 'GAME_NOT_OVER');

  // Forfeit ends game with opponent winning
  const forfeited = rm.forfeit(guestJoin.token);
  assert.equal(forfeited.ok, true);
  if (!forfeited.ok) return;
  assert.equal(forfeited.room.status, 'gameover');
  assert.equal(forfeited.room.state.winner, 0);
  assert.equal(forfeited.room.state.winReason, 'forfeit');

  // Rematch requires both votes and runs a fresh Oẳn Tù Xì
  const v0 = rm.voteRematch(host.token);
  assert.equal(v0.ok, true);
  if (v0.ok) assert.equal(v0.restarted, false);

  const v1 = rm.voteRematch(guestJoin.token);
  assert.equal(v1.ok, true);
  if (v1.ok) {
    assert.equal(v1.restarted, true);
    assert.equal(v1.room.status, 'rps');
    assert.equal(v1.room.rps?.round, 1);
  }
});

test('open rooms list excludes private rooms and reaction cooldown throttles spam', () => {
  let fakeNow = 2000;
  const rm = new RoomManager({ now: () => fakeNow });

  const pub = rm.createRoom('An', { allowQuanNon: false }, undefined, false);
  const priv = rm.createRoom('Bình', { allowQuanNon: true }, undefined, true);
  assert.equal(rm.getOpenRooms().length, 1);
  assert.equal(rm.getOpenRooms()[0].code, pub.room.code);
  assert.equal(rm.getOpenRooms()[0].allowQuanNon, false);

  // Joining public room removes it from open list
  rm.joinRoom(pub.room.code, 'Chi');
  assert.equal(rm.getOpenRooms().length, 0);
  assert.equal(priv.room.isPrivate, true);

  // Reaction cooldown is 750ms
  assert.equal(rm.canSendReaction(pub.token), true);
  assert.equal(rm.canSendReaction(pub.token), false);
  fakeNow += 800;
  assert.equal(rm.canSendReaction(pub.token), true);
});

test('leaveRoom mid-game awards forfeit and disconnect grace expiry awards disconnect win', () => {
  let fakeNow = 1000;
  const rm = new RoomManager({ now: () => fakeNow, turnDurationMs: 60000 });
  const a = rm.createRoom('A');
  const b = rm.joinRoom(a.room.code, 'B');
  assert.equal(b.ok, true);
  if (!b.ok) return;

  rm.submitRpsPick(a.token, 'scissors');
  rm.submitRpsPick(b.token, 'paper');
  fakeNow += 2500;
  rm.tick();
  assert.equal(rm.getRoom(a.room.code)?.status, 'playing');

  // Disconnect B past grace window -> A wins by disconnect
  rm.markDisconnected(b.token);
  fakeNow += 46000;
  const events = rm.tick();
  assert.equal(events.some((e) => e.message.type === 'room:updated'), true);
  assert.equal(events.some((e) => e.message.type === 'opponent:left'), true);
  const room = rm.getRoom(a.room.code)!;
  assert.equal(room.status, 'gameover');
  assert.equal(room.state.winner, 0);
  assert.equal(room.state.winReason, 'disconnect');

  // Now test explicit leave during playing
  const c = rm.createRoom('C');
  const d = rm.joinRoom(c.room.code, 'D');
  assert.equal(d.ok, true);
  if (!d.ok) return;
  rm.submitRpsPick(c.token, 'rock');
  rm.submitRpsPick(d.token, 'scissors');
  fakeNow += 2500;
  rm.tick();
  const left = rm.leaveRoom(c.token);
  assert.equal(left?.reason, 'forfeit');
  assert.equal(left?.room?.status, 'gameover');
  assert.equal(left?.room?.state.winner, 1);
  assert.equal(left?.room?.state.winReason, 'forfeit');
});

test('quickmatch pairs two waiting players cleanly into Oẳn Tù Xì', () => {
  const rm = new RoomManager();
  const q1 = rm.enqueueQuickMatch('tok-1', 'An');
  assert.equal(q1.matched, false);
  assert.equal(rm.getQueueLength(), 1);

  const q2 = rm.enqueueQuickMatch('tok-2', 'Bình');
  assert.equal(q2.matched, true);
  if (!q2.matched) return;
  assert.equal(q2.room.status, 'rps');
  assert.equal(q2.room.players.length, 2);
  assert.equal(rm.getQueueLength(), 0);
});

test('RPS timeout auto-picks missing player and turn timeout auto-plays valid move', () => {
  let fakeNow = 5000;
  const rm = new RoomManager({ now: () => fakeNow, turnDurationMs: 1000 });
  const host = rm.createRoom('An');
  rm.joinRoom(host.room.code, 'Bình');

  // Force RPS timeout -> resolves automatically
  fakeNow = 18000;
  const rpsEvents = rm.tick();
  assert.equal(rpsEvents.length, 1);
  assert.equal(rpsEvents[0].message.type, 'rps:updated');

  // If draw, push through until match enters playing
  for (let i = 0; i < 10 && rm.getRoom(host.room.code)?.status === 'rps'; i++) {
    fakeNow += 15000;
    rm.tick();
  }

  const room = rm.getRoom(host.room.code)!;
  assert.equal(room.status, 'playing');
  const firstTurn = room.state.turn;

  // Before turn deadline -> no move events
  const deadline = room.turnDeadlineMs!;
  fakeNow = deadline - 100;
  assert.equal(rm.tick().length, 0);

  // After turn deadline -> auto-plays move and switches turn
  fakeNow = deadline + 100;
  const events = rm.tick();
  assert.equal(events.length, 1);
  assert.equal(events[0].message.type, 'move:applied');
  if (events[0].message.type === 'move:applied') {
    assert.equal(events[0].message.room.state.turn, firstTurn === 0 ? 1 : 0);
  }
});
