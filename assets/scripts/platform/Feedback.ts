type AudioContextLike = {
    state?: string;
    currentTime: number;
    destination: unknown;
    resume?: () => Promise<void>;
    createOscillator: () => {
        type: string;
        frequency: { setValueAtTime(value: number, time: number): void; exponentialRampToValueAtTime(value: number, time: number): void };
        connect(target: unknown): void;
        start(time?: number): void;
        stop(time?: number): void;
    };
    createGain: () => {
        gain: { setValueAtTime(value: number, time: number): void; exponentialRampToValueAtTime(value: number, time: number): void };
        connect(target: unknown): void;
    };
};

export class Feedback {
    enabled = true;
    private context?: AudioContextLike;

    toggle(): boolean {
        this.enabled = !this.enabled;
        if (this.enabled) this.tone(520, 0.07, 0.03);
        return this.enabled;
    }

    click(): void { this.tone(520, 0.06, 0.025); }
    playerDrop(): void { this.tone(260, 0.09, 0.035); this.vibrate(12); }
    computerDrop(): void { this.tone(190, 0.09, 0.03); }
    win(): void { this.sequence([523, 659, 784], 0.1); this.vibrate(35); }
    lose(): void { this.sequence([330, 262, 196], 0.12); }
    draw(): void { this.sequence([392, 392], 0.12); }

    private sequence(frequencies: readonly number[], spacing: number): void {
        frequencies.forEach((frequency, index) => this.tone(frequency, 0.12, 0.035, index * spacing));
    }

    private tone(frequency: number, duration: number, volume: number, delay = 0): void {
        if (!this.enabled) return;
        try {
            const context = this.getContext();
            if (!context) return;
            void context.resume?.();
            const start = context.currentTime + delay;
            const oscillator = context.createOscillator();
            const gain = context.createGain();
            oscillator.type = 'sine';
            oscillator.frequency.setValueAtTime(frequency, start);
            oscillator.frequency.exponentialRampToValueAtTime(Math.max(80, frequency * 0.82), start + duration);
            gain.gain.setValueAtTime(volume, start);
            gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
            oscillator.connect(gain);
            gain.connect(context.destination);
            oscillator.start(start);
            oscillator.stop(start + duration + 0.02);
        } catch {
            // Audio is optional on hosts without WebAudio support.
        }
    }

    private getContext(): AudioContextLike | undefined {
        if (this.context) return this.context;
        const host = globalThis as unknown as {
            AudioContext?: new () => AudioContextLike;
            webkitAudioContext?: new () => AudioContextLike;
            tt?: { createWebAudioContext?: () => AudioContextLike };
        };
        const Context = host.AudioContext ?? host.webkitAudioContext;
        this.context = Context ? new Context() : host.tt?.createWebAudioContext?.();
        return this.context;
    }

    private vibrate(milliseconds: number): void {
        if (!this.enabled) return;
        const host = globalThis as unknown as {
            navigator?: { vibrate?: (duration: number) => boolean };
            tt?: { vibrateShort?: (options?: { type?: string }) => void };
        };
        try {
            if (host.tt?.vibrateShort) host.tt.vibrateShort({ type: 'light' });
            else host.navigator?.vibrate?.(milliseconds);
        } catch {
            // Haptics are best-effort.
        }
    }
}
