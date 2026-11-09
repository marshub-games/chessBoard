export const BOARD_ROWS = 6;
export const BOARD_COLUMNS = 7;

export enum CellState {
    Empty = 0,
    Player = 1,
    Computer = 2,
}

export enum GamePhase {
    Initializing = 'initializing',
    MainMenu = 'main-menu',
    PlayerTurn = 'player-turn',
    Dropping = 'dropping',
    Checking = 'checking',
    ComputerThinking = 'computer-thinking',
    GameOver = 'game-over',
}

export interface CellPosition {
    row: number;
    column: number;
}

export interface WinResult {
    winner: CellState.Player | CellState.Computer;
    cells: CellPosition[];
}
