/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#eef2f9', 100: '#d5deef', 200: '#a9bcdc', 300: '#7593c2', 400: '#4a6ba3',
          500: '#2f4d82', 600: '#213a66', 700: '#182b4d', 800: '#111f38', 900: '#0b1528', 950: '#070e1c',
        },
        volt: {
          50: '#eafff4', 100: '#cbffe4', 200: '#9bfccd', 300: '#5cf3b0', 400: '#22e58b',
          500: '#00cc74', 600: '#00a85f', 700: '#00844d', 800: '#066840', 900: '#075537',
        },
      },
      fontFamily: {
        sans: ['"Inter Variable"', 'system-ui', 'sans-serif'],
        display: ['"Plus Jakarta Sans Variable"', '"Inter Variable"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(34,229,139,.25), 0 8px 30px -6px rgba(34,229,139,.35)',
        card: '0 1px 2px rgba(11,21,40,.06), 0 8px 24px -12px rgba(11,21,40,.18)',
      },
      keyframes: {
        'fade-up': { '0%': { opacity: 0, transform: 'translateY(12px)' }, '100%': { opacity: 1, transform: 'none' } },
        pulseRing: { '0%': { transform: 'scale(.8)', opacity: .7 }, '100%': { transform: 'scale(2.2)', opacity: 0 } },
      },
      animation: {
        'fade-up': 'fade-up .5s ease-out both',
        'pulse-ring': 'pulseRing 1.8s cubic-bezier(.2,.6,.4,1) infinite',
      },
    },
  },
  plugins: [],
};
