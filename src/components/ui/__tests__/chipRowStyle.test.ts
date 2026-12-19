import { screenGutter, spacing } from '@/theme';
import { CHIP_ROW_SCROLL_STYLE, chipRowContentStyle } from '../chipRowStyle';

describe('chip row style', () => {
  it('never grows or shrinks, so it does not take a share of the screen height', () => {
    // A horizontal ScrollView defaults to flexGrow 1: next to a flex 1 list it swallows the free height.
    expect(CHIP_ROW_SCROLL_STYLE.flexGrow).toBe(0);
    expect(CHIP_ROW_SCROLL_STYLE.flexShrink).toBe(0);
  });

  it('pads the sides with the screen gutter, or not at all inside a padded container', () => {
    expect(chipRowContentStyle(true).paddingHorizontal).toBe(screenGutter);
    expect(chipRowContentStyle(false).paddingHorizontal).toBe(0);
  });

  it('spaces and centers the chips with theme tokens', () => {
    const style = chipRowContentStyle(true);
    expect(style.gap).toBe(spacing.sm);
    expect(style.alignItems).toBe('center');
  });
});
