/**
 * Semantic tokens: what a value is for, per color mode.
 * Every role points at a primitive (`ColorRef`), never at a raw value.
 */
import type { ColorRef } from './primitives.ts';

export const modes = ['light', 'dark'] as const;
export type Mode = (typeof modes)[number];

export interface StatusRoles<T> {
  /** Solid fill, e.g. a badge or button background. */
  default: T;
  /** Tinted background for messages and highlights. */
  subtle: T;
  /** Text and icons on `subtle`. */
  text: T;
  /** Text and icons on `default`. */
  on: T;
}

export interface ColorRoles<T> {
  bg: { canvas: T; surface: T; subtle: T; muted: T; inverse: T };
  text: { primary: T; secondary: T; muted: T; disabled: T; inverse: T; link: T };
  border: { default: T; strong: T; input: T; focus: T };
  brand: StatusRoles<T> & { hover: T; active: T };
  success: StatusRoles<T>;
  warning: StatusRoles<T>;
  danger: StatusRoles<T>;
  info: StatusRoles<T>;
  overlay: { scrim: T };
}

export const colorRoles: Readonly<Record<Mode, ColorRoles<ColorRef>>> = {
  light: {
    bg: { canvas: 'gray.50', surface: 'white', subtle: 'gray.100', muted: 'gray.200', inverse: 'gray.900' },
    text: {
      primary: 'gray.900',
      secondary: 'gray.700',
      muted: 'gray.600',
      disabled: 'gray.400',
      inverse: 'white',
      link: 'brand.700',
    },
    border: { default: 'gray.200', strong: 'gray.300', input: 'gray.500', focus: 'brand.600' },
    brand: {
      default: 'brand.600',
      hover: 'brand.700',
      active: 'brand.800',
      subtle: 'brand.50',
      text: 'brand.700',
      on: 'white',
    },
    success: { default: 'green.600', subtle: 'green.50', text: 'green.700', on: 'white' },
    warning: { default: 'amber.400', subtle: 'amber.50', text: 'amber.700', on: 'gray.950' },
    danger: { default: 'red.600', subtle: 'red.50', text: 'red.700', on: 'white' },
    info: { default: 'blue.600', subtle: 'blue.50', text: 'blue.700', on: 'white' },
    overlay: { scrim: 'gray.950' },
  },
  dark: {
    bg: {
      canvas: 'gray.950',
      surface: 'gray.900',
      subtle: 'gray.800',
      muted: 'gray.700',
      inverse: 'gray.50',
    },
    text: {
      primary: 'gray.50',
      secondary: 'gray.300',
      muted: 'gray.400',
      disabled: 'gray.600',
      inverse: 'gray.900',
      link: 'brand.300',
    },
    border: { default: 'gray.800', strong: 'gray.700', input: 'gray.500', focus: 'brand.400' },
    brand: {
      default: 'brand.400',
      hover: 'brand.300',
      active: 'brand.200',
      subtle: 'brand.950',
      text: 'brand.300',
      on: 'gray.950',
    },
    success: { default: 'green.400', subtle: 'green.950', text: 'green.300', on: 'gray.950' },
    warning: { default: 'amber.400', subtle: 'amber.950', text: 'amber.300', on: 'gray.950' },
    danger: { default: 'red.400', subtle: 'red.950', text: 'red.300', on: 'gray.950' },
    info: { default: 'blue.400', subtle: 'blue.950', text: 'blue.300', on: 'gray.950' },
    overlay: { scrim: 'black' },
  },
};

export interface ShadowLayer {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: ColorRef;
  alpha: number;
}

export type ShadowName = 'sm' | 'md' | 'lg' | 'xl';

export const shadows: Readonly<Record<Mode, Record<ShadowName, readonly ShadowLayer[]>>> = {
  light: {
    sm: [{ x: 0, y: 1, blur: 2, spread: 0, color: 'gray.950', alpha: 0.06 }],
    md: [
      { x: 0, y: 2, blur: 4, spread: -1, color: 'gray.950', alpha: 0.06 },
      { x: 0, y: 4, blur: 8, spread: -2, color: 'gray.950', alpha: 0.08 },
    ],
    lg: [
      { x: 0, y: 4, blur: 6, spread: -2, color: 'gray.950', alpha: 0.05 },
      { x: 0, y: 12, blur: 20, spread: -4, color: 'gray.950', alpha: 0.1 },
    ],
    xl: [
      { x: 0, y: 8, blur: 10, spread: -4, color: 'gray.950', alpha: 0.06 },
      { x: 0, y: 24, blur: 40, spread: -8, color: 'gray.950', alpha: 0.16 },
    ],
  },
  dark: {
    sm: [{ x: 0, y: 1, blur: 2, spread: 0, color: 'black', alpha: 0.4 }],
    md: [{ x: 0, y: 4, blur: 8, spread: -2, color: 'black', alpha: 0.45 }],
    lg: [{ x: 0, y: 12, blur: 20, spread: -4, color: 'black', alpha: 0.5 }],
    xl: [{ x: 0, y: 24, blur: 40, spread: -8, color: 'black', alpha: 0.6 }],
  },
};
