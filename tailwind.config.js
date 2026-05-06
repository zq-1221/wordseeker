/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./src/**/*.{ts,tsx,html}'],
  theme: {
    extend: {
      colors: {
        primary: '#6366f1',
        surface: '#1e1e2e',
        overlay: '#181825',
      },
    },
  },
  plugins: [],
};
