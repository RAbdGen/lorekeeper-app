import { DraftWriter, TEXT_DELAY_MS, type WriterStatus } from '../draftWriter';

/** A `save` whose writes end when the test says so. */
function slow() {
  const started: string[] = [];
  const ends: { resolve: () => void; reject: (e: Error) => void }[] = [];
  let running = 0;
  let overlap = 0;
  const save = (value: string) => {
    started.push(value);
    running += 1;
    overlap = Math.max(overlap, running);
    return new Promise<void>((resolve, reject) => {
      ends.push({
        resolve: () => {
          running -= 1;
          resolve();
        },
        reject: (e) => {
          running -= 1;
          reject(e);
        },
      });
    });
  };
  return { started, ends, save, overlap: () => overlap };
}

const settle = async () => {
  for (let i = 0; i < 10; i += 1) await Promise.resolve();
};

beforeEach(() => {
  jest.useFakeTimers();
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

describe('DraftWriter', () => {
  it('writes a choice at once and a text after the delay, the newest only', async () => {
    const saved: string[] = [];
    const writer = new DraftWriter<string>(async (v) => void saved.push(v));
    writer.set('a', 'choice');
    await settle();
    expect(saved).toEqual(['a']);
    writer.set('t', 'text');
    jest.advanceTimersByTime(TEXT_DELAY_MS - 1);
    writer.set('te', 'text');
    await settle();
    expect(saved).toEqual(['a']);
    // Someone who types without a pause is saved too.
    jest.advanceTimersByTime(1);
    await settle();
    expect(saved).toEqual(['a', 'te']);
  });

  it('never runs two writes at once, and ends on the newest value', async () => {
    const { started, ends, save, overlap } = slow();
    const writer = new DraftWriter<string>(save);
    writer.set('1', 'choice');
    await settle();
    writer.set('2', 'choice');
    writer.set('3', 'choice');
    await settle();
    expect(started).toEqual(['1']);
    ends[0].resolve();
    await settle();
    expect(started).toEqual(['1', '3']);
    ends[1].resolve();
    expect(await writer.flush()).toBe(true);
    expect(started).toEqual(['1', '3']);
    expect(overlap()).toBe(1);
  });

  it('flush writes what waits for the delay, once', async () => {
    const saved: string[] = [];
    const writer = new DraftWriter<string>(async (v) => void saved.push(v));
    writer.set('text', 'text');
    expect(await writer.flush()).toBe(true);
    jest.runAllTimers();
    await settle();
    expect(saved).toEqual(['text']);
  });

  it('keeps a value that could not be written, and tells', async () => {
    const statuses: WriterStatus[] = [];
    let fail = true;
    const saved: string[] = [];
    const writer = new DraftWriter<string>(
      async (v) => {
        if (fail) throw new Error('disk full');
        saved.push(v);
      },
      (s) => statuses.push(s),
    );
    writer.set('a', 'choice');
    expect(await writer.flush()).toBe(false);
    expect(statuses).toContain('error');
    fail = false;
    expect(await writer.flush()).toBe(true);
    expect(saved).toEqual(['a']);
    expect(statuses.at(-1)).toBe('saved');
  });

  it('a newer value replaces one that failed', async () => {
    const { started, ends, save } = slow();
    const writer = new DraftWriter<string>(save);
    writer.set('old', 'choice');
    await settle();
    writer.set('new', 'text');
    ends[0].reject(new Error('no'));
    await settle();
    const done = writer.flush();
    await settle();
    ends[1].resolve();
    expect(await done).toBe(true);
    expect(started).toEqual(['old', 'new']);
  });

  it('stop waits for the write in progress and lets none start; resume writes what waits', async () => {
    const { started, ends, save } = slow();
    const writer = new DraftWriter<string>(save);
    writer.set('a', 'choice');
    await settle();
    writer.set('b', 'text');
    let stopped = false;
    const stopping = writer.stop().then(() => (stopped = true));
    await settle();
    expect(stopped).toBe(false);
    ends[0].resolve();
    await stopping;
    writer.set('c', 'choice');
    expect(await writer.flush()).toBe(false);
    jest.runAllTimers();
    await settle();
    expect(started).toEqual(['a']);
    const resumed = writer.resume();
    await settle();
    ends[1].resolve();
    expect(await resumed).toBe(true);
    expect(started).toEqual(['a', 'c']);
  });
});
