import { CHANGELOG, type ChangelogEntry } from '@/data/changelog';
import { CHANGELOG_STORAGE_KEY, markChangelogRead, unreadChangelog } from '../changelog';

const entry = (id: string): ChangelogEntry => ({ id, date: '2026-01-01', changes: { fr: ['a'], en: ['a'] } });
const entries = [entry('c'), entry('b'), entry('a')];

function storage(lastRead?: string) {
  const map = new Map(lastRead === undefined ? [] : [[CHANGELOG_STORAGE_KEY, lastRead]]);
  return {
    getItemSync: (key: string) => map.get(key) ?? null,
    setItemSync: (key: string, value: string) => void map.set(key, value),
  };
}
const ids = (list: readonly ChangelogEntry[]) => list.map((e) => e.id);

it('shows every entry published since the last one read', () => {
  expect(ids(unreadChangelog(storage('a'), false, entries))).toEqual(['c', 'b']);
  expect(ids(unreadChangelog(storage('a'), true, entries))).toEqual(['c', 'b']);
  expect(unreadChangelog(storage('c'), false, entries)).toEqual([]);
});

it('shows everything after the first downloaded update', () => {
  expect(ids(unreadChangelog(storage(), false, entries))).toEqual(['c', 'b', 'a']);
});

it('stays silent on a fresh install, then shows only what comes next', () => {
  const s = storage();
  expect(unreadChangelog(s, true, entries)).toEqual([]);
  expect(ids(unreadChangelog(s, false, [entry('d'), ...entries]))).toEqual(['d']);
});

it('shows nothing once read, and never blocks on a broken storage', () => {
  const s = storage('a');
  markChangelogRead(s, entries);
  expect(unreadChangelog(s, false, entries)).toEqual([]);
  const broken = {
    getItemSync: () => { throw new Error('x'); },
    setItemSync: () => { throw new Error('x'); },
  };
  expect(unreadChangelog(broken, false, entries)).toEqual([]);
  expect(() => markChangelogRead(broken, entries)).not.toThrow();
});

it('has unique ids, newest first, with the same number of lines in both languages', () => {
  expect(new Set(ids(CHANGELOG)).size).toBe(CHANGELOG.length);
  const dates = CHANGELOG.map((e) => e.date);
  expect(dates).toEqual([...dates].sort().reverse());
  for (const e of CHANGELOG) {
    expect(e.changes.fr.length).toBeGreaterThan(0);
    expect(e.changes.en).toHaveLength(e.changes.fr.length);
  }
});
