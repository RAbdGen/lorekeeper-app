import { BottomTabBar, Tabs } from 'expo-router/js-tabs';
import { StyleSheet } from 'react-native';

import { Icon } from '@/components/ui';
import { UpdateNotice } from '@/components/updates';
import { useT } from '@/i18n';
import { colors, fontFamilies, spacing } from '@/theme';

/**
 * Bottom tabs. Order on screen: Characters, Grimoire, Wiki, Settings. The Grimoire
 * file is `index.tsx`, so it is the screen shown at start-up.
 */
export default function TabsLayout() {
  const { t } = useT();
  return (
    <Tabs
      tabBar={(props) => (
        <>
          <UpdateNotice />
          <BottomTabBar {...props} />
        </>
      )}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.border,
          borderTopWidth: StyleSheet.hairlineWidth,
        },
        tabBarLabelStyle: { fontFamily: fontFamilies.bodyMedium, fontSize: 12, marginBottom: spacing.xxs },
        tabBarItemStyle: { paddingTop: spacing.xs },
      }}
    >
      <Tabs.Screen
        name="characters"
        options={{
          title: t('tabs.characters'),
          tabBarIcon: ({ color }) => <Icon name="characters" color={color} />,
        }}
      />
      <Tabs.Screen
        name="index"
        options={{
          title: t('tabs.grimoire'),
          tabBarIcon: ({ color }) => <Icon name="grimoire" color={color} />,
        }}
      />
      <Tabs.Screen
        name="wiki"
        options={{
          title: t('tabs.wiki'),
          tabBarIcon: ({ color }) => <Icon name="wiki" color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('tabs.settings'),
          tabBarIcon: ({ color }) => <Icon name="settings" color={color} />,
        }}
      />
    </Tabs>
  );
}
