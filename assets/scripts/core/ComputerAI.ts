import { BoardModel } from './BoardModel';
import { CellState } from './GameTypes';
import { WinChecker } from './WinChecker';

const COLUMN_ORDER = [3, 2, 4, 1, 5, 0, 6] as const;
const WIN_SCORE = 1_000_000;

export class ComputerAI {
    constructor(private readonly depth = 5) {}

    chooseMove(
        board: BoardModel,
        computer: CellState.Player | CellState.Computer = CellState.Computer,
        human: CellState.Player | CellState.Computer = CellState.Player,
    ): number {
        const valid = board.getValidColumns(COLUMN_ORDER);
        if (valid.length === 0) return -1;

        const winningMove = this.findImmediate(board, valid, computer);
        if (winningMove >= 0) return winningMove;
        const blockingMove = this.findImmediate(board, valid, human);
        if (blockingMove >= 0) return blockingMove;

        let bestScore = -Infinity;
        let candidates: number[] = [];
        for (const column of valid) {
            const row = board.drop(column, computer);
            const score = this.minimax(board, this.depth - 1, false, -Infinity, Infinity, computer, human, row, column, computer);
            board.undo(column);
            if (score > bestScore) {
                bestScore = score;
                candidates = [column];
            } else if (score === bestScore) {
                candidates.push(column);
            }
        }
        return candidates[Math.floor(Math.random() * candidates.length)] ?? valid[0];
    }

    private findImmediate(board: BoardModel, columns: readonly number[], piece: CellState.Player | CellState.Computer): number {
        for (const column of columns) {
            const row = board.drop(column, piece);
            const wins = row >= 0 && WinChecker.checkFrom(board, row, column)?.winner === piece;
            board.undo(column);
            if (wins) return column;
        }
        return -1;
    }

    private minimax(
        board: BoardModel,
        depth: number,
        maximizing: boolean,
        alpha: number,
        beta: number,
        computer: CellState.Player | CellState.Computer,
        human: CellState.Player | CellState.Computer,
        lastRow: number,
        lastColumn: number,
        lastPiece: CellState.Player | CellState.Computer,
    ): number {
        const win = WinChecker.checkFrom(board, lastRow, lastColumn);
        if (win) return win.winner === computer ? WIN_SCORE + depth : -WIN_SCORE - depth;
        if (board.isFull()) return 0;
        if (depth <= 0) return this.scorePosition(board, computer, human);

        const columns = board.getValidColumns(COLUMN_ORDER);
        if (maximizing) {
            let value = -Infinity;
            for (const column of columns) {
                const row = board.drop(column, computer);
                value = Math.max(value, this.minimax(board, depth - 1, false, alpha, beta, computer, human, row, column, computer));
                board.undo(column);
                alpha = Math.max(alpha, value);
                if (alpha >= beta) break;
            }
            return value;
        }

        let value = Infinity;
        for (const column of columns) {
            const row = board.drop(column, human);
            value = Math.min(value, this.minimax(board, depth - 1, true, alpha, beta, computer, human, row, column, human));
            board.undo(column);
            beta = Math.min(beta, value);
            if (alpha >= beta) break;
        }
        return value;
    }

    private scorePosition(
        board: BoardModel,
        computer: CellState.Player | CellState.Computer,
        human: CellState.Player | CellState.Computer,
    ): number {
        let score = 0;
        for (let row = 0; row < board.rows; row += 1) {
            if (board.get(row, 3) === computer) score += 7;
            if (board.get(row, 3) === human) score -= 7;
        }

        for (let row = 0; row < board.rows; row += 1) {
            for (let column = 0; column <= board.columns - 4; column += 1) {
                score += this.scoreWindow([0, 1, 2, 3].map(offset => board.get(row, column + offset)), computer, human);
            }
        }
        for (let column = 0; column < board.columns; column += 1) {
            for (let row = 0; row <= board.rows - 4; row += 1) {
                score += this.scoreWindow([0, 1, 2, 3].map(offset => board.get(row + offset, column)), computer, human);
            }
        }
        for (let row = 0; row <= board.rows - 4; row += 1) {
            for (let column = 0; column <= board.columns - 4; column += 1) {
                score += this.scoreWindow([0, 1, 2, 3].map(offset => board.get(row + offset, column + offset)), computer, human);
                score += this.scoreWindow([0, 1, 2, 3].map(offset => board.get(row + offset, column + 3 - offset)), computer, human);
            }
        }
        return score;
    }

    private scoreWindow(
        window: readonly CellState[],
        computer: CellState.Player | CellState.Computer,
        human: CellState.Player | CellState.Computer,
    ): number {
        const computers = window.filter(cell => cell === computer).length;
        const humans = window.filter(cell => cell === human).length;
        const empty = 4 - computers - humans;
        if (computers > 0 && humans > 0) return 0;
        if (computers === 4) return 100_000;
        if (humans === 4) return -120_000;
        if (computers === 3 && empty === 1) return 160;
        if (humans === 3 && empty === 1) return -210;
        if (computers === 2 && empty === 2) return 18;
        if (humans === 2 && empty === 2) return -24;
        return 0;
    }
}
