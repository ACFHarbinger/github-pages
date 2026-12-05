/** @type {import('tailwindcss').Config} */

/**
 * Semantic colours read the channel variables from src/styles/tokens.css, so
 * opacity modifiers keep working (`bg-surface/80`, `border-line/60`).
 */
const token = (name) => `rgb(var(--rgb-${name}) / <alpha-value>)`;

module.exports = {
  content: [
    './src/**/*.{js,jsx,ts,tsx}',
    './app/**/*.{js,jsx,ts,tsx}',
    // Legacy report HTML loads Tailwind from a CDN and its own CSS files.
    // Scanning it here copied those utilities into the app stylesheet.
  ],
  darkMode: 'class',
  theme: {
    screens: {
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1536px',
    },
    extend: {
      fontFamily: {
        sans: ['var(--font-family-sans)'],
        display: ['var(--font-family-display)'],
        reading: ['var(--font-family-reading)'],
        serif: ['var(--font-family-reading)'],
        mono: ['var(--font-family-mono)'],
      },
      colors: {
        canvas: token('bg'),
        surface: token('surface'),
        elevated: token('elevated'),
        sunken: token('sunken'),
        ink: token('text'),
        muted: token('muted'),
        subtle: token('subtle'),
        line: token('border'),
        'line-strong': token('border-strong'),
        accent: {
          DEFAULT: token('accent'),
          soft: token('accent-soft'),
          contrast: token('accent-contrast'),
        },
        focus: token('focus'),
        success: token('success'),
        warning: token('warning'),
        danger: token('danger'),
        chart: {
          1: 'var(--color-chart-1)',
          2: 'var(--color-chart-2)',
          3: 'var(--color-chart-3)',
          4: 'var(--color-chart-4)',
          5: 'var(--color-chart-5)',
          6: 'var(--color-chart-6)',
          7: 'var(--color-chart-7)',
          8: 'var(--color-chart-8)',
        },
        // Kept for existing pages.
        slate: {
          850: '#1e293b',
          900: '#0f172a',
        },
        primary: {
          500: '#3b82f6',
          600: '#2563eb',
        },
      },
      maxWidth: {
        measure: 'var(--measure)',
      },
      boxShadow: {
        elevated: 'var(--shadow-elevated)',
      },
      spacing: {
        header: 'var(--header-height)',
      },
    },
  },
  plugins: [],
};
