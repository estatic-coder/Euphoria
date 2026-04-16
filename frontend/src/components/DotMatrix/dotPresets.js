/**
 * dotPresets.js
 * Reusable Nothing OS dot-matrix typography presets.
 * Import these instead of hardcoding values in every component.
 */

export const DOT_PRESETS = {
  hero: { dotSize: 2, gap: 6.5, letterGap: 3.5, glowBlur: 1.5, offOpacity: 0.08 },
  logo: { dotSize: 0.9, gap: 3.2, letterGap: 2.0, glowBlur: 0.2, offOpacity: 0.08 },
  heading: { dotSize: 1.8, gap: 6, letterGap: 3, glowBlur: 1, offOpacity: 0.05 },
  subheading: { dotSize: 1.5, gap: 4.5, letterGap: 2, glowBlur: 0.5, offOpacity: 0.05 },
  small: { dotSize: 1, gap: 3, letterGap: 1.5, glowBlur: 0, offOpacity: 0.05 },
};

export default DOT_PRESETS;
