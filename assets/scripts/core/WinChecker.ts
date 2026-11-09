import { BoardModel } from './BoardModel';
import { CellPosition, CellState, WinResult } from './GameTypes';

const DIRECTIONS: ReadonlyArray<readonly [number, number]> = [
    [0, 1],
    [1, 0],
    [1, 1],
    [1, -1],
];

export class WinChecker {
    static checkFrom(board: BoardModel, row: number, column: number): WinResult | null {
        const piece = board.get(row, column);
        if (piece === CellState.Empty) return null;

        for (const [rowStep, columnStep] of DIRECTIONS) {
            const negative = this.collect(board, row, column, -rowStep, -columnStep, piece).reverse();
            const positive = this.collect(board, row, column, rowStep, columnStep, piece);
            const cells: CellPosition[] = [...negative, { row, column }, ...positive];
            if (cells.length >= 4) {
                return { winner: piece, cells } as WinResult;
            }
        }
        return null;
    }

    static hasWinner(board: BoardModel, piece: CellState.Player | CellState.Computer): boolean {
        for (let row = 0; row < board.rows; row += 1) {
            for (let column = 0; column < board.columns; column += 1) {
                if (board.get(row, column) === piece && this.checkFrom(board, row, column)?.winner === piece) return true;
            }
        }
        return false;
    }

    private static collect(
        board: BoardModel,
        originRow: number,
        originColumn: number,
        rowStep: number,
        columnStep: number,
        piece: CellState,
    ): CellPosition[] {
        const result: CellPosition[] = [];
        let row = originRow + rowStep;
        let column = originColumn + columnStep;
        while (board.isInside(row, column) && board.get(row, column) === piece) {
            result.push({ row, column });
            row += rowStep;
            column += columnStep;
        }
        return result;
    }
}
