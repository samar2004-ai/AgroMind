/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./App.{js,jsx,ts,tsx}", "./src/**/*.{js,jsx,ts,tsx}"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        smartGreen: '#4ADE80',
        smartGreenDim: 'rgba(74,222,128,0.10)',
        smartGreenBorder: 'rgba(74,222,128,0.22)',
        smartGold: '#C9A84C',
        smartText: '#F3F6E9',
        smartTextSub: '#B1C5A5',
        smartTextMuted: '#7A9E7A',
        smartCard: 'rgba(8,18,10,0.78)',
        smartCardBorder: 'rgba(74,222,128,0.08)',
        smartWarn: '#FBBF24',
        smartWarnDim: 'rgba(251,191,36,0.10)',
        smartWarnBorder: 'rgba(251,191,36,0.22)',
        smartDanger: '#F87171',
        smartDangerDim: 'rgba(248,113,113,0.10)',
        smartDangerBorder: 'rgba(248,113,113,0.22)',
        smartInfo: '#60A5FA',
        smartDark: '#050B07',
      },
    },
  },
  plugins: [],
}
