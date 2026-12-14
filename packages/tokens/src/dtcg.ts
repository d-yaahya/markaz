/**
 * Export in the W3C Design Tokens Community Group format (2025.10), for design
 * tools such as Figma plugins and token pipelines. One document per color mode.
 */
import { hexToRgb } from './color.ts';
import type { Theme } from './theme.ts';
import { mapLeaves } from './theme.ts';

type Token = Record<string, unknown>;

function color(hex: string, alpha = 1): Token {
  const { r, g, b } = hexToRgb(hex);
  const c: Token = { colorSpace: 'srgb', components: [r / 255, g / 255, b / 255], hex };
  if (alpha !== 1) c.alpha = alpha;
  return c;
}

const px = (value: number): Token => ({ value, unit: 'px' });

function group(type: string, obj: object, value: (v: unknown) => unknown): Token {
  return { $type: type, ...mapLeaves(obj, (v) => ({ $value: value(v) })) };
}

export function toDtcg(theme: Theme): Token {
  return {
    $description: `@markaz/tokens, ${theme.mode} mode`,
    palette: group('color', theme.palette, (v) => color(v as string)),
    color: group('color', theme.color, (v) => color(v as string)),
    space: group('dimension', theme.space, (v) => px(v as number)),
    size: group('dimension', theme.size, (v) => px(v as number)),
    radius: group('dimension', theme.radius, (v) => px(v as number)),
    borderWidth: group('dimension', theme.borderWidth, (v) => px(v as number)),
    fontFamily: {
      $type: 'fontFamily',
      ...Object.fromEntries(
        Object.entries(theme.font.family).map(([k, v]) => [k, { $value: v.map((f) => f.replace(/"/g, '')) }]),
      ),
    },
    fontSize: group('dimension', theme.font.size, (v) => px(v as number)),
    fontWeight: group('fontWeight', theme.font.weight, (v) => v),
    lineHeight: group('number', theme.font.lineHeight, (v) => v),
    zIndex: group('number', theme.zIndex, (v) => v),
    opacity: group('number', theme.opacity, (v) => v),
    breakpoint: group('dimension', theme.breakpoint, (v) => px(v as number)),
    duration: group('duration', theme.motion.duration, (v) => ({ value: v, unit: 'ms' })),
    easing: {
      $type: 'cubicBezier',
      ...Object.fromEntries(Object.entries(theme.motion.easing).map(([k, v]) => [k, { $value: [...v] }])),
    },
    shadow: {
      $type: 'shadow',
      ...Object.fromEntries(
        Object.entries(theme.shadow).map(([k, layers]) => [
          k,
          {
            $value: layers.map((l) => ({
              color: color(l.color, l.alpha),
              offsetX: px(l.x),
              offsetY: px(l.y),
              blur: px(l.blur),
              spread: px(l.spread),
            })),
          },
        ]),
      ),
    },
  };
}
