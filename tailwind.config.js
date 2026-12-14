const v=n=>`rgb(var(--${n}) / <alpha-value>)`;
export default {darkMode:'class',content:['./index.html','./src/**/*.{ts,tsx}'],
theme:{extend:{colors:{bg:v('bg'),side:v('side'),card:v('card'),ink:v('text'),mut:v('mut'),line:v('line'),accent:'#8B5CF6',cyan:'#22D3EE',ok:'#22C55E'},
fontFamily:{sans:['"Plus Jakarta Sans"','system-ui','sans-serif'],display:['"Space Grotesk"','system-ui','sans-serif']}}},plugins:[]};
