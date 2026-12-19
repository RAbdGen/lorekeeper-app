import { splitFlexStyle } from '../flexStyle';

describe('splitFlexStyle', () => {
  it('moves flex sizing to the outer style and keeps the rest inside', () => {
    const { outer, inner } = splitFlexStyle({ flex: 1, flexDirection: 'row', minHeight: 48 });
    expect(outer).toEqual({ flex: 1 });
    expect(inner).toEqual({ flexDirection: 'row', minHeight: 48 });
  });

  it('moves alignSelf to the outer style: it positions the pressable in its parent, so `block` buttons stretch', () => {
    const { outer, inner } = splitFlexStyle({ alignSelf: 'stretch', minHeight: 48 });
    expect(outer).toEqual({ alignSelf: 'stretch' });
    expect(inner).toEqual({ minHeight: 48 });
  });

  it('flattens style arrays and ignores falsy entries', () => {
    const { outer, inner } = splitFlexStyle([{ padding: 4 }, false, { flexGrow: 2, flexBasis: 0 }]);
    expect(outer).toEqual({ flexGrow: 2, flexBasis: 0 });
    expect(inner).toEqual({ padding: 4 });
  });

  it('leaves a style without flex sizing entirely inside', () => {
    expect(splitFlexStyle({ width: 44, height: 44 })).toEqual({ outer: {}, inner: { width: 44, height: 44 } });
    expect(splitFlexStyle(undefined)).toEqual({ outer: {}, inner: {} });
  });

  it('bounds the outer pressable: a percentage on the inner view would be relative to itself', () => {
    expect(splitFlexStyle({ flexShrink: 1, maxWidth: '100%', minHeight: 32 })).toEqual({
      outer: { flexShrink: 1, maxWidth: '100%' },
      inner: { minHeight: 32 },
    });
  });
});
