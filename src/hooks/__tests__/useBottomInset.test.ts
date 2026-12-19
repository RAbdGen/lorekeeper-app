import { bottomPadding } from '../useBottomInset';

describe('bottomPadding', () => {
  it('adds the system inset to the margin', () => {
    expect(bottomPadding(48, 24)).toBe(72);
  });

  it('keeps the margin alone when there is no inset (gesture navigation off, tab screens)', () => {
    expect(bottomPadding(0, 24)).toBe(24);
  });

  it('ignores a negative inset', () => {
    expect(bottomPadding(-5, 24)).toBe(24);
  });

  it('drops the system inset while the keyboard covers it', () => {
    expect(bottomPadding(48, 32, true)).toBe(32);
    expect(bottomPadding(48, 32, false)).toBe(80);
  });
});
