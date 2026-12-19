import { decodeBase64 } from '../base64';

const roundTrip = (bytes: number[]) => Buffer.from(bytes).toString('base64');

describe('decodeBase64', () => {
  it('decodes every padding length', () => {
    for (const bytes of [[], [1], [1, 2], [1, 2, 3], [0, 255, 128, 7, 64]]) {
      expect(Array.from(decodeBase64(roundTrip(bytes)))).toEqual(bytes);
    }
  });
  it('matches Node on a large random buffer, with line breaks', () => {
    const bytes = Array.from({ length: 5000 }, (_, i) => (i * 7919) % 256);
    const b64 = roundTrip(bytes).replace(/(.{76})/g, '$1\n');
    expect(Array.from(decodeBase64(b64))).toEqual(bytes);
  });
  it('rejects invalid characters', () => {
    expect(() => decodeBase64('ab*d')).toThrow();
  });
});
