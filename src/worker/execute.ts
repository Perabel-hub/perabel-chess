import { createBoardExecutor } from '@perabel-hub/game-core';
import { ChessEngine } from '../chess/chess.engine.js';

export const execute = createBoardExecutor('chess', new ChessEngine());
