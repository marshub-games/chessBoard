export const MAX_STAMINA = 30;
export const ROUND_STAMINA_COST = 2;
export const STAMINA_RECOVERY_MS = 2 * 60 * 1000;

export interface StaminaSnapshot {
    stamina: number;
    updatedAt: number;
}

export class StaminaSystem {
    private stamina: number;
    private updatedAt: number;

    constructor(snapshot?: Partial<StaminaSnapshot> | null, now = Date.now()) {
        const savedStamina = Number(snapshot?.stamina);
        const savedUpdatedAt = Number(snapshot?.updatedAt);
        this.stamina = Number.isFinite(savedStamina)
            ? Math.max(0, Math.min(MAX_STAMINA, Math.trunc(savedStamina)))
            : MAX_STAMINA;
        this.updatedAt = Number.isFinite(savedUpdatedAt) && savedUpdatedAt > 0
            ? Math.min(savedUpdatedAt, now)
            : now;
        this.sync(now);
    }

    sync(now = Date.now()): boolean {
        if (now < this.updatedAt) {
            this.updatedAt = now;
            return true;
        }
        if (this.stamina >= MAX_STAMINA) return false;

        const recovered = Math.floor((now - this.updatedAt) / STAMINA_RECOVERY_MS);
        if (recovered <= 0) return false;

        this.stamina = Math.min(MAX_STAMINA, this.stamina + recovered);
        this.updatedAt = this.stamina >= MAX_STAMINA
            ? now
            : this.updatedAt + recovered * STAMINA_RECOVERY_MS;
        return true;
    }

    spend(amount = ROUND_STAMINA_COST, now = Date.now()): boolean {
        this.sync(now);
        if (amount <= 0 || this.stamina < amount) return false;
        const wasFull = this.stamina >= MAX_STAMINA;
        this.stamina -= amount;
        if (wasFull) this.updatedAt = now;
        return true;
    }

    get value(): number {
        return this.stamina;
    }

    get isFull(): boolean {
        return this.stamina >= MAX_STAMINA;
    }

    millisecondsUntilNext(now = Date.now()): number {
        if (this.stamina >= MAX_STAMINA) return 0;
        return Math.max(0, STAMINA_RECOVERY_MS - (now - this.updatedAt));
    }

    toSnapshot(): StaminaSnapshot {
        return { stamina: this.stamina, updatedAt: this.updatedAt };
    }
}
