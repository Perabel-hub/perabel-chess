import type { RoomBase } from '@perabel-hub/game-core';
import type { GameType } from '../chess/game.types.js';
import type { BoardState } from '../chess/board.types.js';

export interface GameRoom extends RoomBase<GameType> {
  boardGame?: BoardState | null;
}
