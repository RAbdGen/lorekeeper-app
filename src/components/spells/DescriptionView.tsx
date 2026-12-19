import { StyleSheet, View } from 'react-native';

import { Text } from '@/components/ui';
import type { DescriptionBlock } from '@/features/spells';
import { colors, fontFamilies, radii, spacing } from '@/theme';
import { StatBlock } from './StatBlock';
import { TableBlock } from './TableBlock';

/** Renders the parsed description markup: paragraphs, bullet lists, tables and creature stat blocks. */
interface DescriptionViewProps {
  blocks: readonly DescriptionBlock[];
  /** Off inside a tappable card: selectable text swallows the taps on Android. */
  selectable?: boolean;
}

export function DescriptionView({ blocks, selectable = true }: DescriptionViewProps) {
  return (
    <View style={styles.container}>
      {blocks.map((block, index) => {
        switch (block.type) {
          case 'paragraph':
            return (
              <Text key={index} variant="body" style={styles.paragraph} selectable={selectable}>
                {block.text}
              </Text>
            );
          case 'list':
            return (
              <View key={index} style={styles.list}>
                {block.items.map((item, i) => (
                  <View key={i} style={styles.item}>
                    <View style={styles.bullet} />
                    <Text variant="body" style={styles.itemText} selectable={selectable}>
                      {item}
                    </Text>
                  </View>
                ))}
              </View>
            );
          case 'table':
            return <TableBlock key={index} header={block.header} rows={block.rows} selectable={selectable} />;
          case 'statblock':
            return <StatBlock key={index} block={block} />;
        }
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.md },
  paragraph: { lineHeight: 25 },
  list: { gap: spacing.sm },
  item: { flexDirection: 'row', gap: spacing.md, paddingRight: spacing.sm },
  bullet: {
    width: 5,
    height: 5,
    marginTop: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
  },
  itemText: { flex: 1, lineHeight: 25, fontFamily: fontFamilies.body },
});
