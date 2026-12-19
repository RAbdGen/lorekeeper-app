import { outOfMode, spellEditionBadgeMode } from '../spellPicker';

const srd = (edition: '2014' | '2024') => ({ source: 'srd' as const, edition });

describe('outOfMode, the rule shared by the sheet and the spell picker', () => {
  it('names the 2014 mode for a 2024 spell, and the 2024 mode for a 2014 spell', () => {
    expect(outOfMode(srd('2024'), '2014')).toBe('2014');
    expect(outOfMode(srd('2014'), '2024')).toBe('2024');
    expect(outOfMode({ source: 'imported', edition: '2014' }, '2024')).toBe('2024');
  });

  it('is null for a spell the mode allows', () => {
    expect(outOfMode(srd('2014'), '2014')).toBeNull();
    expect(outOfMode(srd('2024'), '2024')).toBeNull();
  });

  it('is never set in homebrew, whatever the spell', () => {
    expect(outOfMode(srd('2014'), 'homebrew')).toBeNull();
    expect(outOfMode(srd('2024'), 'homebrew')).toBeNull();
    expect(outOfMode({ source: 'imported', edition: '2014' }, 'homebrew')).toBeNull();
  });

  it('is never set for a custom spell, which belongs to no edition', () => {
    expect(outOfMode({ source: 'custom', edition: '2024' }, '2014')).toBeNull();
    expect(outOfMode({ source: 'custom', edition: '2014' }, '2024')).toBeNull();
  });
});

describe('spellEditionBadgeMode', () => {
  it('always names the edition in homebrew, never in 2014, only for legacy spells in 2024', () => {
    expect(spellEditionBadgeMode('homebrew')).toBe('always');
    expect(spellEditionBadgeMode('2014')).toBe('never');
    expect(spellEditionBadgeMode('2024')).toBe('legacy');
  });
});
