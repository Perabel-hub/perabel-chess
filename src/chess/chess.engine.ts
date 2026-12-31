import { randomUUID } from 'node:crypto';
import { startChess, playChess } from './king-capture.js';
import type { GameRoom } from '../rooms/room.types.js';
import type { BoardState } from './board.types.js';
type Command = {
    id?: unknown;
    moveNumber?: unknown;
    from?: unknown;
    to?: unknown;
    pass?: unknown;
    promotion?: unknown;
    action?: unknown;
};
export class ChessEngine {
    start(room: GameRoom) {
        if (room.gameType !== 'chess' || room.players.length !== 2)
            throw new Error('2인 보드게임 설정을 확인해 주세요.');
        const type = room.gameType, width = 8, height = width;
        const g: BoardState = { id: randomUUID(), type, phase: 'playing', players: [...room.players], width, height, board: Array<string>(width * height).fill(''), moves: [], turnId: room.players[0], winnerId: null, result: '', startedAt: Date.now(), finishedAt: null, legalMoves: [], passes: 0, captures: [0, 0] };
        startChess(g);
        room.boardGame = g;
        return room;
    }
    private finish(g: BoardState, winner: string | null, result: string) {
        g.phase = 'finished';
        g.winnerId = winner;
        g.result = result;
        g.turnId = '';
        g.finishedAt = Date.now();
        g.legalMoves = [];
    }
    move(room: GameRoom, actor: string, data: Command) {
        const g = room.boardGame;
        if (!g || room.gameType !== g.type || room.status !== 'playing' || g.phase === 'finished' || data?.id !== g.id || !room.players.includes(actor) || !g.players.includes(actor))
            throw new Error('현재 대국의 참가자만 둘 수 있어요.');
        if (Object.keys(room.disconnected ?? {}).length)
            throw new Error('상대방의 재접속을 기다리고 있어요.');
        if (data.moveNumber !== g.moves.length)
            throw new Error('최신 대국 상태를 확인해 주세요.');
        if (g.turnId !== actor)
            throw new Error('내 차례에 둘 수 있어요.');
        const move = g.legalMoves.find(m => data.pass === true ? m.pass === true : !m.pass && m.to === data.to && (m.from === undefined || m.from === data.from) && (!m.promotion || m.promotion === (data.promotion ?? 'q')));
        if (!move)
            throw new Error('둘 수 없는 위치예요.');
        const other = 1 - g.players.indexOf(actor);
        const outcome = playChess(g, move);
        if (outcome === 'mate') this.finish(g, actor, '체크메이트 · 승리');
        else if (outcome === 'capture') this.finish(g, actor, '킹 포획 · 승리');
        else if (outcome === 'draw') this.finish(g, null, '무승부');
        else g.turnId = g.players[other];
        return room;
    }
    resign(room: GameRoom, actor: string, data: {
        id?: unknown;
    }) {
        const g = room.boardGame;
        if (!g || g.id !== data?.id || g.phase === 'finished' || !g.players.includes(actor) || !room.players.includes(actor))
            throw new Error('진행 중인 대국을 확인해 주세요.');
        this.finish(g, g.players.find(p => p !== actor) ?? null, '기권 · 상대 승리');
        return room;
    }
    leave(room: GameRoom, actor: string) {
        const g = room.boardGame;
        if (g && g.phase !== 'finished' && g.players.includes(actor))
            this.finish(g, g.players.find(p => p !== actor) ?? null, '상대방 퇴장 · 부전승');
    }
}
