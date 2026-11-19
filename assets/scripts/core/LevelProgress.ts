export interface LevelConfig {
    readonly id: number;
    readonly name: string;
    readonly depth: number;
    readonly difficulty: string;
    readonly computerFirst: boolean;
}

export const LEVELS: readonly LevelConfig[] = [
    { id: 1, name: 'First Connection', depth: 1, difficulty: 'BEGINNER', computerFirst: false },
    { id: 2, name: 'Your First Defense', depth: 1, difficulty: 'BEGINNER', computerFirst: true },
    { id: 3, name: 'Build Your Line', depth: 2, difficulty: 'EASY', computerFirst: false },
    { id: 4, name: 'Counterattack', depth: 2, difficulty: 'EASY', computerFirst: true },
    { id: 5, name: 'Center Control', depth: 3, difficulty: 'NORMAL', computerFirst: false },
    { id: 6, name: 'Second Move', depth: 3, difficulty: 'NORMAL', computerFirst: true },
    { id: 7, name: 'Double Threat', depth: 4, difficulty: 'HARD', computerFirst: false },
    { id: 8, name: 'Strong Defense', depth: 4, difficulty: 'HARD', computerFirst: true },
    { id: 9, name: 'Expert Match', depth: 5, difficulty: 'EXPERT', computerFirst: false },
    { id: 10, name: 'Final Challenge', depth: 5, difficulty: 'EXPERT', computerFirst: true },
];

// Temporary playtest switch. Set false to restore sequential level unlocking.
export const TEMP_UNLOCK_ALL_LEVELS = true;

/** Track actual victories separately from the temporary level access override. */
export class LevelProgress {
    private readonly completed = new Set<number>();

    constructor(snapshot?: unknown, private readonly unlockAll = TEMP_UNLOCK_ALL_LEVELS) {
        if (!Array.isArray(snapshot)) return;
        for (const id of snapshot) if (this.isValidId(id)) this.completed.add(id);
    }

    get completedCount(): number { return this.completed.size; }
    get recommendedId(): number { return LEVELS.find(level => !this.completed.has(level.id))?.id ?? LEVELS.length; }
    isUnlocked(id: number): boolean { return this.isValidId(id) && (this.unlockAll || id <= this.recommendedId); }
    isCompleted(id: number): boolean { return this.completed.has(id); }

    complete(id: number): boolean {
        if (!this.isUnlocked(id) || this.isCompleted(id)) return false;
        this.completed.add(id);
        return true;
    }

    toSnapshot(): number[] { return LEVELS.filter(level => this.completed.has(level.id)).map(level => level.id); }

    private isValidId(id: number): boolean { return Number.isInteger(id) && id >= 1 && id <= LEVELS.length; }
}
