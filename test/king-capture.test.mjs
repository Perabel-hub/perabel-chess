import assert from 'node:assert/strict';
import test from 'node:test';
import { execute } from '../dist/worker/execute.js';
import { chessMoves, playChess } from '../dist/chess/king-capture.js';

const index = square => (8 - Number(square[1])) * 8 + 'abcdefgh'.indexOf(square[0]);
function match() {
  const base = { gameType: 'chess', version: 1 };
  let room = execute({ ...base, operation: 'start', actor: 'a', room: {
    players: ['a','b'], hostId: 'a', gameType: 'chess', status: 'watting', spectatorIds: [],
  } });
  return {
    get game() { return room.boardGame; },
    play(...steps) {
      for (const step of steps) {
        const g = room.boardGame;
        const data = { id: g.id, moveNumber: g.moves.length, from: index(step), to: index(step.slice(2)), promotion: step[4] };
        room = execute({ ...base, room, operation: 'boardMove', actor: g.turnId, data });
      }
    },
  };
}

test('Fool’s mate ends the match at once', () => {
  const h = match();
  assert.equal(h.game.legalMoves.length, 20);
  assert.throws(() => h.play('e1e3'));
  assert.throws(() => h.play('a1a3'));
  h.play('f2f3','e7e5','g2g4','d8h4');
  assert.equal(h.game.phase, 'finished');
  assert.equal(h.game.winnerId, 'b');
  assert.equal(h.game.result, '체크메이트 · 승리');
  assert.equal(h.game.board[60], 'K');
  assert.deepEqual(h.game.legalMoves, []);
  assert.throws(() => h.play('a2a3'));
});

test('a check that is ignored is no mate, and the king can then be taken', () => {
  const h = match();
  h.play('e2e4','f7f6','d1h5');
  assert.equal(h.game.phase, 'playing');
  h.play('a7a6','h5e8');
  assert.equal(h.game.phase, 'finished');
  assert.equal(h.game.winnerId, 'a');
  assert.equal(h.game.result, '킹 포획 · 승리');
  assert.equal(h.game.board.includes('k'), false);
});

/** Plays one move on a position made of { square: piece }. */
function after(pieces, step, castling = '-') {
  const g = { board: Array(64).fill(''), moves: [], fen: `8/8/8/8/8/8/8/8 w ${castling} - 0 1` };
  for (const [at, piece] of Object.entries(pieces)) g.board[index(at)] = piece;
  return playChess(g, { from: index(step), to: index(step.slice(2)) });
}
test('a mate needs an attack and no way to step aside, block, take or win first', () => {
  const back = { g8: 'k', f7: 'p', g7: 'p', h7: 'p', a1: 'R', g1: 'K' };
  assert.equal(after(back, 'a1a8'), 'mate');
  assert.equal(after({ ...back, h7: '', h6: 'p' }, 'a1a8'), 'playing');
  assert.equal(after({ ...back, d2: 'r' }, 'a1a8'), 'playing');
  assert.equal(after({ ...back, c6: 'b' }, 'a1a8'), 'playing');
  assert.equal(after({ ...back, g2: 'r' }, 'a1a8'), 'playing');
  // No attack: the king has only bad moves, which are still allowed.
  assert.equal(after({ h8: 'k', f6: 'Q', a1: 'K' }, 'f6f7'), 'playing');
});

test('castling does not get a king out of a mate', () => {
  const pieces = { e8: 'k', h8: 'r', d8: 'r', d7: 'p', f7: 'p', g7: 'p', h7: 'p', b1: 'R', a3: 'B', g2: 'K' };
  assert.equal(after(pieces, 'b1e1', 'k'), 'mate');
  assert.equal(after({ ...pieces, a3: '' }, 'b1e1', 'k'), 'playing');
});

test('kings may enter attacked squares and pinned pieces may move', () => {
  const h = match();
  h.play('e2e4','d7d5','e1e2','c8g4','e2e3','g4e2','e3d4','e7e5');
  h.play('d4d5','d8d5');
  assert.equal(h.game.winnerId,'b');
  const board = Array(64).fill('');
  board[60]='K'; board[52]='R'; board[4]='r'; board[59]='k';
  const moves = chessMoves(board, true, '-', '-');
  assert.ok(moves.some(m => m.from===52 && m.to===51));
  assert.ok(moves.some(m => m.from===60 && m.to===59));
  assert.ok(!moves.some(m => m.from===60 && m.to===52));
});

test('castling moves both pieces, and moving a rook out and back forfeits that right', () => {
  const h = match();
  h.play('g1f3','a7a6','e2e3','a6a5','f1e2','b7b6','e1g1');
  assert.deepEqual(h.game.board.slice(60), ['', 'R', 'K', '']);
  assert.equal(h.game.fen.split(' ')[2], 'kq');
  const other = match();
  other.play('h2h4','a7a5','h1h3','a5a4','h3h1');
  assert.equal(other.game.fen.split(' ')[2], 'Qkq');
});

test('en passant is available for one reply only, without crossing a file edge', () => {
  const h = match();
  h.play('e2e4','a7a6','e4e5','d7d5');
  assert.equal(h.game.fen.split(' ')[3], 'd6');
  h.play('e5d6');
  assert.equal(h.game.board[index('d5')], '');
  assert.equal(h.game.board[index('d6')], 'P');
  const other = match();
  other.play('e2e4','a7a6','e4e5','d7d5','h2h3','a6a5');
  assert.throws(() => other.play('e5d6'));
});

test('promotion supports all four choices, including a capture of the king', () => {
  const g = { board: Array(64).fill(''), moves: [], fen: '8/8/8/8/8/8/8/8 w - - 0 1' };
  g.board[8]='P'; g.board[1]='k'; g.board[60]='K';
  const moves = chessMoves(g.board,true,'-','-').filter(m=>m.from===8);
  assert.equal(moves.length,8);
  assert.deepEqual(moves.filter(m=>m.to===1).map(m=>m.promotion), ['q','r','b','n']);
  assert.equal(playChess(g, moves.find(m=>m.to===1 && m.promotion==='n')), 'capture');
  assert.equal(g.board[1],'N');
});

test('threefold repetition and 50 moves are draws, two kings can still play', () => {
  const h = match();
  const loop = ['g1f3','g8f6','f3g1','f6g8'];
  h.play(...loop, ...loop);
  assert.equal(h.game.phase,'finished');
  assert.equal(h.game.winnerId,null);
  const g = { board:Array(64).fill(''), moves:[], fen:'4k3/8/8/8/8/8/8/4K3 w - - 98 50' };
  g.board[60]='K'; g.board[4]='k';
  assert.equal(playChess(g,{from:60,to:52}),'playing');
  assert.equal(playChess(g,{from:4,to:12}),'draw');
});
