import tailwindcssAnimate from 'tailwindcss-animate'

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  safelist: [
    'line-clamp-1',
    'line-clamp-2',
    'line-clamp-3',
    'line-clamp-4',
    'line-clamp-5',
    'line-clamp-6',
  ],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--background)',
        surface: {
          DEFAULT: 'var(--surface)',
          raised: 'var(--surface-raised)',
          subtle: 'var(--surface-subtle)',
          muted: 'var(--surface-muted)',
        },
        sidebar: {
          DEFAULT: 'var(--sidebar-background)',
          foreground: 'var(--sidebar-foreground)',
          muted: 'var(--sidebar-muted)',
          primary: 'var(--sidebar-primary)',
          'primary-foreground': 'var(--sidebar-primary-foreground)',
          accent: 'var(--sidebar-accent)',
          'accent-foreground': 'var(--sidebar-accent-foreground)',
          border: 'var(--sidebar-border)',
          ring: 'var(--sidebar-ring)',
        },
        brand: {
          DEFAULT: 'var(--brand)',
          gold: 'var(--accent)',
          goldDark: 'var(--brand)',
          goldInk: 'var(--brand)',
          goldMuted: 'var(--brand)',
          soft: 'var(--tint)',
          navy: 'var(--ink)',
          dark: 'var(--ink)',
          canvas: '#EFECE6',
          surface: '#FFFFFF',
          surfaceAlt: '#F7F4EF',
          border: '#E6DDD5',
          obsidian: '#181411',
          success: '#146C35',
          warning: '#9A4106',
          error: '#B41538',
          info: '#075985',
        }
      },
      fontFamily: {
        sans: ['"Be Vietnam Pro"', 'Roboto', 'sans-serif'],
        headline: ['"Be Vietnam Pro"', 'Roboto', 'Arial', 'sans-serif'],
        sansation: ['"Be Vietnam Pro"', 'Roboto', 'Arial', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'monospace'],
      },
      backdropBlur: {
        xs: '2px',
      },
      boxShadow: {
        '2xs': '0 1px 2px 0 rgba(22, 19, 22, 0.04)',
        'xs': '0 1px 3px 0 rgba(22, 19, 22, 0.06)',
      },
      borderWidth: {
        '3': '3px',
      }
    },
  },
  plugins: [tailwindcssAnimate],
}
