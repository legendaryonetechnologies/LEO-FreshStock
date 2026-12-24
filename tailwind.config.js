/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        forest: {
          50: '#f0f7f2',
          100: '#d8ebd9',
          200: '#b3d7b8',
          300: '#82ba8c',
          400: '#539962',
          500: '#337c45',
          600: '#246234',
          700: '#1d4e2a',
          800: '#173e22',
          900: '#122f1b',
          950: '#0a1c10',
        },
        limefresh: {
          50: '#f7fee7',
          100: '#ecfccb',
          200: '#d9f99d',
          300: '#bef264',
          400: '#a3e635',
          500: '#84cc16',
          600: '#65a30d',
          700: '#4d7c0f',
          800: '#3f6212',
          900: '#365314',
        },
        canvas: {
          DEFAULT: '#f6f8f5',
          subtle: '#eef2ec',
          card: '#ffffff',
          dark: '#0c1610',
          darkCard: '#122118',
          darkSubtle: '#182b20',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        soft: '0 1px 2px rgba(10, 28, 16, 0.05), 0 4px 12px rgba(10, 28, 16, 0.04)',
        elevated: '0 8px 28px rgba(10, 28, 16, 0.12)',
      },
    },
  },
  plugins: [],
};
