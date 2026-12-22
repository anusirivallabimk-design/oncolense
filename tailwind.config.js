const v = (n) => `rgb(var(--${n}) / <alpha-value>)`;
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: v('bg'),
        side: v('side'),
        card: v('card'),
        ink: v('text'),
        mut: v('mut'),
        line: v('line'),
        accent: '#9B7CF6',
        lavender: '#C4B5FD',
        lilac: '#EDE9FE',
        pink: '#F472B6',
        babypink: '#FBCFE8',
        blush: '#FDF2F8',
        cyan: '#60BDF8',
        lightblue: '#BAE6FD',
        ice: '#F0F9FF',
        ok: '#34D399',
        rose: '#FB7185',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        pastel: '0 10px 35px -10px rgba(155, 124, 246, 0.22), 0 4px 16px -6px rgba(244, 114, 182, 0.14)',
        'pastel-lg': '0 20px 50px -15px rgba(155, 124, 246, 0.26), 0 8px 24px -10px rgba(96, 189, 248, 0.2)',
      },
    },
  },
  plugins: [],
};
