// Re-export everything from the consolidated theme file
// This file exists for backwards compatibility - all values now live in constants/theme.ts
export {
  tokens,
  withAlpha,
  hex,
  getColor,
} from '../constants/theme';

export type {
  ColorToken,
  RadiusToken,
  SpaceToken,
  FontSizeToken,
  FontWeightToken,
} from '../constants/theme';
