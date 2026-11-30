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
          gold: '#F47C20',
          goldDark: '#A83E08',
          goldMuted: '#A94109',
          navy: '#2D3748',
          dark: '#241D19',
          surface: '#FFFFFF',
          surfaceAlt: '#FEFAF7',
          border: '#EADFD7',
          success: '#25663A',
          warning: '#82510C',
          error: '#9B292A',
          info: '#325A83',
        }
      },
      fontFamily: {
        sans: ['Roboto', 'sans-serif'],
        headline: ['Roboto', 'Arial', 'sans-serif'],
        sansation: ['Roboto', 'Arial', 'sans-serif'],
      },
      backdropBlur: {
        xs: '2px',
      },
      boxShadow: {
        '2xs': '0 1px 2px 0 rgba(0, 0, 0, 0.03)',
        'xs': '0 1px 2px 0 rgba(0, 0, 0, 0.05)',
      },
      borderWidth: {
        '3': '3px',
      }
    },
  },
  plugins: [tailwindcssAnimate],
}
