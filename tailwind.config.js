/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#0F172A',
        grey: '#64748B',
        line: '#E2E8F0',
        canvas: '#F5F6FB',
        brand: { DEFAULT: '#6366F1', violet: '#8B5CF6', pink: '#EC4899', deep: '#312E81' },
        buy: '#10B981',
        sell: '#F43F5E',
      },
      fontFamily: {
        sans: ['Rubik', 'system-ui', 'sans-serif'],
      },
      // fixed type scale — use only these
      fontSize: {
        label: ['11px', { lineHeight: '14px' }],
        body: ['12px', { lineHeight: '16px' }],
        ctl: ['13px', { lineHeight: '18px' }],
        title: ['15px', { lineHeight: '20px' }],
        page: ['18px', { lineHeight: '24px' }],
        hero: ['24px', { lineHeight: '30px' }],
      },
      maxWidth: { page: '1280px' },
      boxShadow: {
        card: '0 1px 2px rgba(15,23,42,0.04), 0 4px 16px rgba(15,23,42,0.06)',
        'card-hover': '0 2px 4px rgba(15,23,42,0.06), 0 12px 32px rgba(15,23,42,0.10)',
        pop: '0 8px 28px rgba(15,23,42,0.16)',
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(8px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.5s cubic-bezier(0.22,1,0.36,1) backwards',
        'fade-in': 'fade-in 0.4s ease-out backwards',
        shimmer: 'shimmer 1.4s linear infinite',
      },
    },
  },
  plugins: [],
};
