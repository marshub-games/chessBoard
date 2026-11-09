import { BoardModel } from '../assets/scripts/core/BoardModel';
import { ComputerAI } from '../assets/scripts/core/ComputerAI';
import { CellState } from '../assets/scripts/core/GameTypes';
import { MAX_STAMINA, ROUND_STAMINA_COST, STAMINA_RECOVERY_MS, StaminaSystem } from '../assets/scripts/core/StaminaSystem';
import { WinChecker } from '../assets/scripts/core/WinChecker';

function assert(condition: unknown, message: string): asserts condition {
    if (!condition) throw new Error(message);
}

function run(name: string, test: () => void): void {
    test();
    console.log(`PASS ${name}`);
}

run('pieces stack from the bottom and a full column is rejected', () => {
    const board = new BoardModel();
    for (let row = 0; row < 6; row += 1) assert(board.drop(2, CellState.Player) === row, `expected row ${row}`);
    assert(board.drop(2, CellState.Computer) === -1, 'full column accepted another piece');
    assert(board.isColumnFull(2), 'full column not reported as full');
});

run('horizontal four is detected', () => {
    const board = new BoardModel();
    for (let column = 0; column < 4; column += 1) board.drop(column, CellState.Player);
    const result = WinChecker.checkFrom(board, 0, 3);
    assert(result?.winner === CellState.Player && result.cells.length === 4, 'horizontal win missing');
});

run('vertical four is detected', () => {
    const board = new BoardModel();
    let row = -1;
    for (let index = 0; index < 4; index += 1) row = board.drop(5, CellState.Computer);
    assert(WinChecker.checkFrom(board, row, 5)?.winner === CellState.Computer, 'vertical win missing');
});

run('ascending diagonal four is detected', () => {
    const board = new BoardModel();
    board.drop(0, CellState.Player);
    board.drop(1, CellState.Computer); board.drop(1, CellState.Player);
    board.drop(2, CellState.Computer); board.drop(2, CellState.Computer); board.drop(2, CellState.Player);
    board.drop(3, CellState.Computer); board.drop(3, CellState.Computer); board.drop(3, CellState.Computer);
    const row = board.drop(3, CellState.Player);
    assert(WinChecker.checkFrom(board, row, 3)?.winner === CellState.Player, 'ascending diagonal win missing');
});

run('descending diagonal four is detected', () => {
    const board = new BoardModel();
    board.drop(3, CellState.Player);
    board.drop(2, CellState.Computer); board.drop(2, CellState.Player);
    board.drop(1, CellState.Computer); board.drop(1, CellState.Computer); board.drop(1, CellState.Player);
    board.drop(0, CellState.Computer); board.drop(0, CellState.Computer); board.drop(0, CellState.Computer);
    const row = board.drop(0, CellState.Player);
    assert(WinChecker.checkFrom(board, row, 0)?.winner === CellState.Player, 'descending diagonal win missing');
});

run('AI takes an immediate winning move', () => {
    const board = new BoardModel();
    board.drop(0, CellState.Computer);
    board.drop(1, CellState.Computer);
    board.drop(2, CellState.Computer);
    assert(new ComputerAI(4).chooseMove(board) === 3, 'AI missed immediate win');
});

run('AI blocks an immediate player win', () => {
    const board = new BoardModel();
    board.drop(0, CellState.Player);
    board.drop(1, CellState.Player);
    board.drop(2, CellState.Player);
    assert(new ComputerAI(4).chooseMove(board) === 3, 'AI missed immediate block');
});

run('AI never returns a full column', () => {
    const board = new BoardModel();
    for (let row = 0; row < 6; row += 1) board.drop(3, row % 2 ? CellState.Player : CellState.Computer);
    const choice = new ComputerAI(3).chooseMove(board);
    assert(choice >= 0 && choice < 7 && choice !== 3 && !board.isColumnFull(choice), 'AI returned an illegal column');
});

run('stamina starts full and each new round costs two points', () => {
    const stamina = new StaminaSystem(null, 1_000);
    assert(stamina.value === MAX_STAMINA, 'new player stamina was not full');
    assert(stamina.spend(ROUND_STAMINA_COST, 1_000), 'full stamina could not start a round');
    assert(Number(stamina.value) === 28, 'round did not cost exactly two stamina');
});

run('stamina restores one point every two minutes including offline time', () => {
    const stamina = new StaminaSystem({ stamina: 24, updatedAt: 1_000 }, 1_000 + STAMINA_RECOVERY_MS * 3 + 25_000);
    assert(stamina.value === 27, 'offline recovery did not restore one point per interval');
    assert(stamina.millisecondsUntilNext(1_000 + STAMINA_RECOVERY_MS * 3 + 25_000) === STAMINA_RECOVERY_MS - 25_000, 'partial recovery progress was not preserved');
});

run('stamina is capped at thirty and blocks a round below the cost', () => {
    const capped = new StaminaSystem({ stamina: 29, updatedAt: 1_000 }, 1_000 + STAMINA_RECOVERY_MS * 5);
    assert(capped.value === MAX_STAMINA, 'stamina exceeded or missed its cap');
    const empty = new StaminaSystem({ stamina: 1, updatedAt: 1_000 }, 1_000);
    assert(!empty.spend(ROUND_STAMINA_COST, 1_000), 'round started without enough stamina');
    assert(empty.value === 1, 'failed spend changed stamina');
});

console.log('All Connect Four logic checks passed.');
