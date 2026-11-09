import { BOARD_COLUMNS, BOARD_ROWS, CellState } from './GameTypes';

/** Pure Connect Four board state. Row zero is the physical bottom row. */
export class BoardModel {
    readonly rows = BOARD_ROWS;
    readonly columns = BOARD_COLUMNS;
    private readonly cells: CellState[][];
    private occupied = 0;

    constructor(source?: readonly (readonly CellState[])[]) {
        this.cells = Array.from({ length: this.rows }, (_, row) =>
            Array.from({ length: this.columns }, (_, column) => source?.[row]?.[column] ?? CellState.Empty),
        );
        for (const row of this.cells) {
            for (const cell of row) if (cell !== CellState.Empty) this.occupied += 1;
        }
    }

    get moveCount(): number { return this.occupied; }

    get(row: number, column: number): CellState {
        if (!this.isInside(row, column)) return CellState.Empty;
        return this.cells[row][column];
    }

    isInside(row: number, column: number): boolean {
        return row >= 0 && row < this.rows && column >= 0 && column < this.columns;
    }

    getDropRow(column: number): number {
        if (column < 0 || column >= this.columns) return -1;
        for (let row = 0; row < this.rows; row += 1) {
            if (this.cells[row][column] === CellState.Empty) return row;
        }
        return -1;
    }

    isColumnFull(column: number): boolean { return this.getDropRow(column) < 0; }

    getValidColumns(preferredOrder: readonly number[] = [3, 2, 4, 1, 5, 0, 6]): number[] {
        return preferredOrder.filter(column => this.getDropRow(column) >= 0);
    }

    drop(column: number, piece: CellState.Player | CellState.Computer): number {
        const row = this.getDropRow(column);
        if (row < 0) return -1;
        this.cells[row][column] = piece;
        this.occupied += 1;
        return row;
    }

    undo(column: number): boolean {
        if (column < 0 || column >= this.columns) return false;
        for (let row = this.rows - 1; row >= 0; row -= 1) {
            if (this.cells[row][column] !== CellState.Empty) {
                this.cells[row][column] = CellState.Empty;
                this.occupied -= 1;
                return true;
            }
        }
        return false;
    }

    isFull(): boolean { return this.occupied >= this.rows * this.columns; }

    clear(): void {
        for (const row of this.cells) row.fill(CellState.Empty);
        this.occupied = 0;
    }

    clone(): BoardModel { return new BoardModel(this.cells); }

    toArray(): CellState[][] { return this.cells.map(row => [...row]); }
}
