import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canExecuteMove,
  createInitialGameState,
  executeMove,
  isBothQuanEmpty,
  previewMove,
  rowTotalDan,
  settleDebts,
} from './rules';
import { chooseAiMove, getHintMove } from './ai';

test('initial board has 5 dân in each small pit and 1 quan in each mandarin pit', () => {
  const s = createInitialGameState();
  for (let i = 0; i < 12; i++) {
    if (i === 5 || i === 11) {
      assert.equal(s.pits[i].hasQuan, true);
      assert.equal(s.pits[i].dan, 0);
    } else {
      assert.equal(s.pits[i].hasQuan, false);
      assert.equal(s.pits[i].dan, 5);
    }
  }
  assert.equal(s.turn, 0);
  assert.deepEqual(s.scores, [0, 0]);
  assert.equal(s.phase, 'playing');
});

test('cannot move opponent pits, quan pits, or empty pits', () => {
  const s = createInitialGameState();
  assert.equal(canExecuteMove(s, 0, 1), true);
  assert.equal(canExecuteMove(s, 6, 1), false); // opponent
  assert.equal(canExecuteMove(s, 5, 1), false); // quan
  assert.equal(canExecuteMove(s, 11, -1), false); // quan
  s.pits[2].dan = 0;
  assert.equal(canExecuteMove(s, 2, 1), false); // empty
});

test('chain sowing stops before a Mandarin (Quan) pit', () => {
  const s = createInitialGameState();
  // Put 2 stones in pit 2, 1 stone in pit 4 -> drop 3, 4; next is pit 5 (Quan) -> stop
  s.pits.forEach((p) => {
    p.dan = 0;
  });
  s.pits[2].dan = 2;
  s.pits[4].dan = 1;
  s.pits[6].dan = 1; // keep opponent populated

  const res = executeMove(s, 2, 1);
  assert.equal(res.nextState.pits[2].dan, 0);
  assert.equal(res.nextState.pits[3].dan, 1);
  assert.equal(res.nextState.pits[4].dan, 2);
  assert.equal(res.nextState.pits[5].hasQuan, true);
  assert.equal(res.nextState.turn, 1);
  assert.equal(res.summary.pointsCaptured, 0);
});

test('single capture and multi-capture (liên hoàn) award points accurately', () => {
  const s = createInitialGameState({ allowQuanNon: true, quanValue: 10 });
  s.pits.forEach((p) => {
    p.dan = 0;
    p.hasQuan = false;
  });
  // Setup: P0 pit 0 has 1 stone -> lands on 1.
  // 2 is empty, 3 has 4 dân -> capture 3!
  // 4 is empty, 5 has Quan + 2 dân -> capture 5! (Liên hoàn x2)
  // 6 is non-empty -> stop chain.
  s.pits[0].dan = 1;
  s.pits[3].dan = 4;
  s.pits[5].hasQuan = true;
  s.pits[5].dan = 2;
  s.pits[6].dan = 3;
  s.pits[11].hasQuan = true;

  const res = executeMove(s, 0, 1);
  assert.equal(res.summary.comboCount, 2);
  assert.equal(res.summary.quanCaptured, 1);
  assert.equal(res.summary.danCaptured, 6);
  assert.equal(res.summary.pointsCaptured, 16);
  assert.equal(res.nextState.scores[0], 16);
  assert.equal(res.nextState.pits[3].dan, 0);
  assert.equal(res.nextState.pits[5].hasQuan, false);
  assert.equal(res.nextState.pits[5].dan, 0);
});

test('Quan Non protection blocks capturing unripened Quan when disabled', () => {
  const s = createInitialGameState({ allowQuanNon: false, quanValue: 10 });
  s.pits.forEach((p) => {
    p.dan = 0;
    p.hasQuan = false;
  });
  s.pits[2].dan = 1; // drops on 3
  // 4 empty, 5 has Quan + only 2 dân (< 5) -> protected!
  s.pits[5].hasQuan = true;
  s.pits[5].dan = 2;
  s.pits[6].dan = 3; // blocks liên hoàn chain after 5
  s.pits[11].hasQuan = true;

  const res = executeMove(s, 2, 1);
  assert.equal(res.summary.pointsCaptured, 0);
  assert.equal(res.nextState.pits[5].hasQuan, true);
  assert.equal(res.nextState.pits[5].dan, 2);

  // With 5 dân accompanying Quan, capture IS allowed
  s.pits[5].dan = 5;
  const res2 = executeMove(s, 2, 1);
  assert.equal(res2.summary.pointsCaptured, 15);
  assert.equal(res2.nextState.pits[5].hasQuan, false);
});

test('Rải Quân automatically re-seeds an empty row and borrows when score < 5', () => {
  const s = createInitialGameState();
  s.pits.forEach((p) => {
    p.dan = 0;
  });
  s.pits[0].dan = 1; // P0 plays and still keeps P1 empty!
  s.scores = [10, 2]; // P1 only has 2 points, must borrow 3 from P0

  const res = executeMove(s, 0, 1);
  assert.equal(res.summary.reseededPlayer, 1);
  assert.equal(rowTotalDan(res.nextState, 1), 5);
  assert.equal(res.nextState.scores[1], 0);
  assert.equal(res.nextState.scores[0], 7); // 10 - 3 borrowed
  assert.equal(res.nextState.debts[1], 3);

  // Verify debt settlement logic
  const settled = settleDebts(res.nextState);
  assert.deepEqual(settled, [10, -3]);
});

test('both Quan pits empty triggers sweep and gameover', () => {
  const s = createInitialGameState();
  s.pits.forEach((p) => {
    p.dan = 0;
    p.hasQuan = false;
  });
  s.pits[2].dan = 1; // drops on 3, 4 empty, captures Quan at 5
  s.pits[5].hasQuan = true;
  s.pits[6].dan = 4; // remaining P1 dân (blocks chain)
  s.pits[0].dan = 3; // remaining P0 dân
  s.scores = [10, 12];

  const res = executeMove(s, 2, 1);
  assert.equal(isBothQuanEmpty(res.nextState), true);
  assert.equal(res.nextState.phase, 'gameover');
  // P0: 10 + 10(quan) + 3(pit 0) + 1(dropped pit 3) = 24; P1: 12 + 4(pit 6) = 16
  assert.deepEqual(res.nextState.scores, [24, 16]);
  assert.equal(res.nextState.winner, 0);
});

test('previewMove matches actual capture outcome', () => {
  const s = createInitialGameState();
  s.pits[0].dan = 1;
  s.pits[1].dan = 2;
  s.pits[2].dan = 0;
  s.pits[3].dan = 6;
  const preview = previewMove(s, 0, 1);
  assert.ok(preview);
  const actual = executeMove(s, 0, 1);
  assert.equal(preview.estimatedCapture, actual.summary.pointsCaptured);
});

test('AI and hint return valid moves across difficulties', () => {
  const s = createInitialGameState();
  const easy = chooseAiMove(s, 'easy', () => 0.1);
  const med = chooseAiMove(s, 'medium', () => 0.1);
  const hard = chooseAiMove(s, 'hard', () => 0.1);
  const hint = getHintMove(s);

  for (const m of [easy, med, hard, hint]) {
    assert.ok(m);
    assert.equal(canExecuteMove(s, m.pitIndex, m.dir), true);
  }
});

test('total stone conservation holds over full simulated game', () => {
  let s = createInitialGameState();
  const initialTotalValue = 10 * 5 + 2 * 10; // 70 total points in game
  let steps = 0;

  while (s.phase === 'playing' && steps < 200) {
    const m = chooseAiMove(s, 'easy', () => (steps * 0.37) % 1);
    assert.ok(m, 'AI must always have a valid move while playing');
    s = executeMove(s, m.pitIndex, m.dir).nextState;

    const boardVal = s.pits.reduce(
      (sum, p) => sum + p.dan + (p.hasQuan ? s.rules.quanValue : 0),
      0,
    );
    const total = boardVal + s.scores[0] + s.scores[1];
    assert.equal(total, initialTotalValue, `Points must conserve at step ${steps}`);
    steps += 1;
  }
  assert.equal(s.phase, 'gameover', 'Full game must always reach gameover cleanly');
});

test('wrapping 13-stone move distributes accurately across all 12 pits and lands back in origin', () => {
  const s = createInitialGameState();
  s.pits.forEach((p) => {
    p.dan = 0;
  });
  s.pits[0].dan = 13;
  s.pits[5].hasQuan = true;
  s.pits[11].hasQuan = true;

  const res = executeMove(s, 0, 1);
  // 13 stones wrap completely around 12 pits: pit 0 gets 1, pits 1..11 get 1, then 13th stone drops on pit 1 -> wait:
  // start at 0, drops on 1,2,3,4,5,6,7,8,9,10,11,0(12th),1(13th) -> pit 1 has 2 -> picks up pit 1 and drops on 2, 3!
  const dropSteps = res.steps.filter((st) => st.type === 'drop');
  assert.ok(dropSteps.length >= 13);
  assert.equal(dropSteps[11].toPit, 0, '12th dropped stone wraps back into origin pit 0');
  assert.equal(dropSteps[12].toPit, 1, '13th dropped stone wraps onto pit 1');
  const totalBoard = res.nextState.pits.reduce(
    (sum, p) => sum + p.dan + (p.hasQuan ? 10 : 0),
    0,
  );
  assert.equal(totalBoard + res.nextState.scores[0] + res.nextState.scores[1], 33);
});

test('Rải Quân conserves exact points even when combined captured scores < 5', () => {
  const s = createInitialGameState();
  s.pits.forEach((p) => {
    p.dan = 0;
  });
  s.pits[0].dan = 1; // P0 plays into pit 1 -> P1 has 0 dân
  s.scores = [1, 2]; // combined = 3 < 5!

  const res = executeMove(s, 0, 1);
  const total =
    res.nextState.pits.reduce((sum, p) => sum + p.dan, 0) +
    res.nextState.scores[0] +
    res.nextState.scores[1];
  assert.equal(total, 4); // 1 on board + 1 P0 + 2 P1 = 4 exact!
  assert.equal(rowTotalDan(res.nextState, 1), 3);
  assert.equal(res.nextState.debts[1], 1);
});

test('full game with Quan Non disabled reaches gameover with exact 70-point conservation', () => {
  let s = createInitialGameState({ allowQuanNon: false, quanValue: 10 });
  let steps = 0;
  while (s.phase === 'playing' && steps < 200) {
    const m = chooseAiMove(s, 'medium', () => ((steps * 0.61) % 1));
    assert.ok(m);
    const pv = previewMove(s, m.pitIndex, m.dir);
    assert.ok(pv);
    const res = executeMove(s, m.pitIndex, m.dir);
    assert.equal(pv.estimatedCapture, res.summary.pointsCaptured);
    s = res.nextState;
    const total =
      s.pits.reduce((sum, p) => sum + p.dan + (p.hasQuan ? 10 : 0), 0) +
      s.scores[0] +
      s.scores[1];
    assert.equal(total, 70);
    steps += 1;
  }
  assert.equal(s.phase, 'gameover');
  assert.equal(s.scores[0] + s.scores[1], 70);
});
