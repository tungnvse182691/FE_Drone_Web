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
        brand: {
          gold: '#F97316',
          goldDark: '#EA580C',
          goldMuted: '#C2410C',
          soft: '#FFF7ED',
          navy: '#2D3748',
          dark: '#1C1917',
          surface: '#FFFFFF',
          surfaceAlt: '#FAF8F5',
          border: '#E6DDD5',
          success: '#15803D',
          warning: '#B45309',
          error: '#B91C1C',
          info: '#1D4ED8',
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
