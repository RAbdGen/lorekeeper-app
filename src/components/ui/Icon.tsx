import type { ColorValue } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

export type IconName =
  | 'characters'
  | 'grimoire'
  | 'settings'
  | 'wiki'
  | 'search'
  | 'close'
  | 'chevron-down'
  | 'check'
  | 'sparkle'
  | 'plus'
  | 'minus'
  | 'edit'
  | 'copy'
  | 'trash'
  | 'chevron-right'
  | 'pin'
  | 'dice';

interface IconProps {
  name: IconName;
  color: ColorValue;
  size?: number;
  /** Filled instead of outlined (pin only). */
  filled?: boolean;
}

/**
 * Small stroke icon set drawn on a 24-unit grid. Hand-drawn paths keep the
 * icons consistent and work in Expo Go without an icon font.
 */
export function Icon({ name, color, size = 24, filled = false }: IconProps) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color}
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {name === 'characters' && (
        <>
          <Circle cx={12} cy={8} r={3.5} />
          <Path d="M5 20c.6-3.7 3.2-5.5 7-5.5s6.4 1.8 7 5.5" />
        </>
      )}
      {name === 'grimoire' && (
        <>
          <Path d="M6.5 3.5h10a2 2 0 0 1 2 2V19a1.5 1.5 0 0 1-1.5 1.5H7A2.5 2.5 0 0 1 4.5 18V5.5a2 2 0 0 1 2-2Z" />
          <Path d="M4.5 18A2.5 2.5 0 0 1 7 15.5h11.5" />
          <Path d="M12.5 7.2l.7 1.6 1.6.7-1.6.7-.7 1.6-.7-1.6-1.6-.7 1.6-.7.7-1.6Z" />
        </>
      )}
      {name === 'wiki' && (
        <>
          <Path d="M12 6.5C10 5 7 4.5 3.5 5v12.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5Z" />
          <Path d="M12 6.5V19" />
        </>
      )}
      {name === 'settings' && (
        <>
          <Path d="M4 7h9M17 7h3M4 17h3M11 17h9M4 12h16" />
          <Circle cx={15} cy={7} r={2} />
          <Circle cx={9} cy={17} r={2} />
        </>
      )}
      {name === 'search' && (
        <>
          <Circle cx={11} cy={11} r={6.5} />
          <Path d="M16 16l4.5 4.5" />
        </>
      )}
      {name === 'close' && <Path d="M6 6l12 12M18 6L6 18" />}
      {name === 'chevron-down' && <Path d="M6.5 9.5L12 15l5.5-5.5" />}
      {name === 'check' && <Path d="M5 12.5l4.5 4.5L19 7.5" />}
      {name === 'plus' && <Path d="M12 5v14M5 12h14" />}
      {name === 'minus' && <Path d="M5 12h14" />}
      {name === 'edit' && (
        <>
          <Path d="M14.5 5.5l4 4L9 19H5v-4l9.5-9.5Z" />
          <Path d="M12.5 7.5l4 4" />
        </>
      )}
      {name === 'copy' && (
        <>
          <Path d="M9 9h10v10H9z" />
          <Path d="M5 15V5h10" />
        </>
      )}
      {name === 'trash' && (
        <>
          <Path d="M4.5 7h15M10 4h4M6.5 7l1 13h9l1-13" />
          <Path d="M10.5 11v5.5M13.5 11v5.5" />
        </>
      )}
      {name === 'chevron-right' && <Path d="M9.5 6.5L15 12l-5.5 5.5" />}
      {name === 'dice' && (
        <>
          <Path d="M12 3l8 4.5v9L12 21l-8-4.5v-9L12 3Z" />
          <Path d="M12 8l4.2 7H7.8L12 8ZM12 3v5M4 7.5L7.8 15M20 7.5L16.2 15M7.8 15L12 21l4.2-6" />
        </>
      )}
      {name === 'pin' && (
        <>
          <Path d="M9 4h6l-.8 6 3.3 3.5h-11L9.8 10 9 4Z" fill={filled ? color : 'none'} />
          <Path d="M12 13.5v7" />
        </>
      )}
      {name === 'sparkle' && (
        <>
          <Path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
          <Path d="M18.5 16.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6.6-1.4Z" />
        </>
      )}
    </Svg>
  );
}
