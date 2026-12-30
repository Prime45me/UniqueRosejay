import localFont from 'next/font/local';

/*
 * Typography (design handoff §4, "2 + 1 rule"): display serif, UI sans, data mono. The files are part of the
 * project (app/fonts, see docs/ASSET_ATTRIBUTION.md), so a build needs no connection to Google Fonts.
 *
 * Each family has a Latin file and an extended one (accented letters and currency signs such as ₵), which the
 * browser fetches only when a page uses such a character. tailwind.config.ts puts them in order, followed by the
 * size-matched system fonts from globals.css. next/font needs literal values, hence the repetition.
 */

const display = localFont({
  src: [
    { path: './fonts/cormorant-garamond-latin.woff2', weight: '500 600', style: 'normal' },
    { path: './fonts/cormorant-garamond-italic-latin.woff2', weight: '500 600', style: 'italic' }
  ],
  variable: '--font-display',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }]
});

const displayExtended = localFont({
  src: [
    { path: './fonts/cormorant-garamond-latin-ext.woff2', weight: '500 600', style: 'normal' },
    { path: './fonts/cormorant-garamond-italic-latin-ext.woff2', weight: '500 600', style: 'italic' }
  ],
  variable: '--font-display-ext',
  display: 'swap',
  adjustFontFallback: false,
  preload: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF' }]
});

const sans = localFont({
  src: [
    { path: './fonts/plus-jakarta-sans-latin.woff2', weight: '400 700', style: 'normal' }
  ],
  variable: '--font-sans',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }]
});

const sansExtended = localFont({
  src: [
    { path: './fonts/plus-jakarta-sans-latin-ext.woff2', weight: '400 700', style: 'normal' }
  ],
  variable: '--font-sans-ext',
  display: 'swap',
  adjustFontFallback: false,
  preload: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF' }]
});

const mono = localFont({
  src: [
    { path: './fonts/ibm-plex-mono-400-latin.woff2', weight: '400', style: 'normal' },
    { path: './fonts/ibm-plex-mono-500-latin.woff2', weight: '500', style: 'normal' }
  ],
  variable: '--font-mono',
  display: 'swap',
  adjustFontFallback: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0000-00FF, U+0131, U+0152-0153, U+02BB-02BC, U+02C6, U+02DA, U+02DC, U+0304, U+0308, U+0329, U+2000-206F, U+20AC, U+2122, U+2191, U+2193, U+2212, U+2215, U+FEFF, U+FFFD' }]
});

const monoExtended = localFont({
  src: [
    { path: './fonts/ibm-plex-mono-400-latin-ext.woff2', weight: '400', style: 'normal' },
    { path: './fonts/ibm-plex-mono-500-latin-ext.woff2', weight: '500', style: 'normal' }
  ],
  variable: '--font-mono-ext',
  display: 'swap',
  adjustFontFallback: false,
  preload: false,
  declarations: [{ prop: 'unicode-range', value: 'U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+02DD-02FF, U+0304, U+0308, U+0329, U+1D00-1DBF, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C4, U+2113, U+2C60-2C7F, U+A720-A7FF' }]
});

export const fontVariables = [display, displayExtended, sans, sansExtended, mono, monoExtended].map((font) => font.variable).join(' ');
