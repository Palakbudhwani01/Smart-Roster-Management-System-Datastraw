/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'sans-serif'],
      },
      colors: {
        // Datastraw Technologies exact primary cobalt (#1f40cb)
        indigo: {
          50: '#f0f4ff',
          100: '#e0e7ff',
          200: '#c7d4ff',
          300: '#9db4ff',
          400: '#6b8bff',
          500: '#3559e0',
          600: '#1f40cb',
          700: '#1834aa',
          800: '#162c8a',
          900: '#152870',
          950: '#0c1742',
        },
        datastraw: {
          blue: '#1f40cb',
          'blue-dark': '#1834aa',
          ink: '#191c1d',
          surface: '#f8f9fa',
          muted: '#f3f4f5',
          border: '#e8eaf0',
        },
      },
      boxShadow: {
        'card': '0 1px 2px 0 rgba(25, 28, 29, 0.03), 0 1px 3px 0 rgba(25, 28, 29, 0.04)',
        'card-hover': '0 6px 18px -6px rgba(31, 64, 203, 0.12), 0 2px 6px -2px rgba(25, 28, 29, 0.05)',
        'dropdown': '0 12px 30px -8px rgba(25, 28, 29, 0.12), 0 4px 12px -4px rgba(25, 28, 29, 0.06)',
      },
    },
  },
  plugins: [],
};
