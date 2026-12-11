import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/**/*.{js,ts,jsx,tsx,mdx}',
    '../../packages/ui/src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
      },
      boxShadow: {
        glass: '0 8px 32px rgba(15, 23, 42, 0.06), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
        'glass-lg': '0 20px 50px rgba(15, 23, 42, 0.08), inset 0 1px 0 rgba(255, 255, 255, 0.95)',
      },
      keyframes: {
        auroraFloat: {
          '0%, 100%': { transform: 'translate3d(0px, 0px, 0px) scale(1)' },
          '50%': { transform: 'translate3d(24px, -18px, 0px) scale(1.06)' },
        },
        auroraFloatSlow: {
          '0%, 100%': { transform: 'translate3d(0px, 0px, 0px) scale(1)' },
          '50%': { transform: 'translate3d(-28px, 20px, 0px) scale(1.08)' },
        },
        gentleBob: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-7px)' },
        },
      },
      animation: {
        'aurora-1': 'auroraFloat 14s ease-in-out infinite',
        'aurora-2': 'auroraFloatSlow 18s ease-in-out infinite',
        'gentle-bob': 'gentleBob 4.8s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

export default config;
