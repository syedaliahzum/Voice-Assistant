/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        warm: {
          50: '#fdf8f0',
          100: '#f5ead6',
          200: '#e8d5b0',
          300: '#d4b882',
          400: '#c4a060',
          500: '#b4943e',
          600: '#967530',
          700: '#755a25',
          800: '#5a4420',
          900: '#3d2e16',
          950: '#1f170b',
        },
        surface: {
          DEFAULT: '#0a0a0a',
          50: '#1a1a1a',
          100: '#151515',
          200: '#111111',
          300: '#0d0d0d',
        },
      },
      fontFamily: {
        serif: ['Playfair Display', 'Georgia', 'Times New Roman', 'serif'],
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
