/** A choice is written at once, a typed text after a delay. */
export type ChangeKind = 'choice' | 'text';
export type WriterStatus = 'saved' | 'pending' | 'error';

export const TEXT_DELAY_MS = 600;

/**
 * Writes the successive values of a draft, one at a time and in order: a write waits for the previous one,
 * and only the newest value is written. A value that could not be written is kept for the next try.
 */
export class DraftWriter<T> {
  private pending: { value: T } | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private tail: Promise<boolean> = Promise.resolve(true);
  private stopped = false;
  private readonly save: (value: T) => Promise<void>;
  private readonly onStatus: (status: WriterStatus) => void;
  private readonly delayMs: number;

  constructor(
    save: (value: T) => Promise<void>,
    onStatus: (status: WriterStatus) => void = () => undefined,
    delayMs: number = TEXT_DELAY_MS,
  ) {
    this.save = save;
    this.onStatus = onStatus;
    this.delayMs = delayMs;
  }

  set(value: T, kind: ChangeKind): void {
    this.pending = { value };
    if (this.stopped) return;
    this.onStatus('pending');
    if (kind === 'choice') void this.flush();
    // Not pushed back by the next key: someone who types without a pause is saved too.
    else this.timer ??= setTimeout(() => void this.flush(), this.delayMs);
  }

  /** Writes what waits. False when the newest value is not stored. */
  flush(): Promise<boolean> {
    this.clearTimer();
    this.tail = this.tail.then(() => this.write());
    return this.tail;
  }

  /** No write from now on; resolves when the one in progress is over. What waits is kept for `resume`. */
  async stop(): Promise<void> {
    this.stopped = true;
    this.clearTimer();
    await this.tail;
  }

  resume(): Promise<boolean> {
    this.stopped = false;
    return this.flush();
  }

  private clearTimer(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  private async write(): Promise<boolean> {
    if (this.pending === null) return true;
    if (this.stopped) return false;
    const { value } = this.pending;
    this.pending = null;
    try {
      await this.save(value);
    } catch (e) {
      console.warn('[creation] draft not saved', e instanceof Error ? e.message : e);
      // A newer value may have come meanwhile: it replaces this one.
      this.pending ??= { value };
      this.onStatus('error');
      return false;
    }
    if (this.pending === null) this.onStatus('saved');
    return true;
  }
}
