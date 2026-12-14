/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        canvas: '#090D16',
        surface: '#111827',
        elevated: '#1B2433',
        cyan: {
          DEFAULT: '#06B6D4',
        },
        violet: {
          DEFAULT: '#8B5CF6',
        },
      },
    },
  },
  plugins: [],
};
