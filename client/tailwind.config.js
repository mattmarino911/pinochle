/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        felt: '#1a5c2a',
        'felt-dark': '#134520',
      },
    },
  },
  plugins: [],
}

