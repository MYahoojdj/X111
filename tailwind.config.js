/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: '#090d18',
        surface: '#111827',
        panel: '#171f30',
        line: '#263247',
        muted: '#94a3b8',
        brand: '#287cff',
        accent: '#63a4ff',
        bp: { bg: '#0c0d11', mid: '#17181f', accent: '#2b8cff', win: '#5eead4', lose: '#ff5d73', text: '#f4f1ff' },
      },
      fontFamily: { 'bp-ui': ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'], 'bp-mono': ['ui-monospace', 'monospace'] },
      boxShadow: { glow: '0 8px 32px rgb(40 124 255 / 22%)' },
    },
  },
  safelist: ["from-purple-600","via-violet-700","to-indigo-900","from-[#07173b]","via-[#0a101e]","to-[#050913]","from-[#1d0b35]","via-[#10091e]","to-[#08070d]","from-blue-500","via-indigo-600","to-blue-900","from-[#031324]","via-[#0c1019]","to-[#040810]","from-emerald-600","via-teal-700","to-emerald-950","from-rose-600","via-pink-700","to-rose-950","from-[#2a0f10]","via-[#070c18]","to-[#040811]","from-[#4b92df]","via-[#2677b9]","to-[#17344c]","via-green-700","to-teal-950","from-violet-600","via-purple-700","to-violet-950","from-indigo-600","via-blue-700","to-indigo-950","from-[#091d4a]","via-[#08132d]","to-[#063e5b]","from-[#0d3b2e]","via-[#123a2c]","to-[#07241c]","from-[#2a0c12]","via-[#12081a]","to-[#0a0612]","from-[#173f2b]","via-[#11271d]","to-[#090c0a]","from-[#321257]","via-[#171020]","to-[#09090d]","from-[#31115f]","from-[#0c1b3a]","via-[#0a1226]","to-[#060914]","from-[#071b2b]","via-[#21104a]","to-[#090712]","from-[#051f35]","via-[#35105f]","to-[#090615]","from-[#101341]","via-[#2b1457]","to-[#120918]"],
  plugins: [],
}
