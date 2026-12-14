import {useEffect,useState} from 'react';
import {Link} from 'react-router-dom';
import {Dna,Brain,Sparkles,FlaskConical,BarChart3,ArrowRight} from 'lucide-react';
import {Btn,Card} from '../components/ui';
function Helix(){
 const [t,setT]=useState(0);
 useEffect(()=>{let r=0;const f=(n:number)=>{setT(n/700);r=requestAnimationFrame(f)};r=requestAnimationFrame(f);return()=>cancelAnimationFrame(r)},[]);
 return <svg viewBox="0 0 200 440" className="h-[420px] w-full max-w-[220px]" aria-hidden>
  {Array.from({length:22},(_,i)=>{const y=10+i*19.5,s=Math.sin(i*.6+t),x1=100+70*s,x2=100-70*s,z=Math.cos(i*.6+t);
   return <g key={i}><line x1={x1} x2={x2} y1={y} y2={y} stroke="#94A3B8" strokeOpacity=".25"/>
   <circle cx={x1} cy={y} r={5+z*2} fill="#8B5CF6" opacity={.6+z*.3}/><circle cx={x2} cy={y} r={5-z*2} fill="#22D3EE" opacity={.6-z*.3}/></g>})}</svg>;
}
const F=[[Brain,'AI subtype prediction','Logistic Regression, SVM and Random Forest classify LumA, LumB, Basal and HER2.'],
 [Sparkles,'SHAP explainability','See which genes push a prediction toward or away from each subtype.'],
 [Dna,'Biomarker discovery','Rank candidate genes with importance, ANOVA F-statistics and p-values.'],
 [BarChart3,'Genomic analytics','Inspect dataset, preprocessing and model performance in one workspace.']] as const;
export default function Landing(){
 return <div className="min-h-screen">
  <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5"><span className="flex items-center gap-2 font-display text-xl font-bold"><Dna className="text-accent"/>OncoLens</span>
   <nav className="hidden gap-6 text-sm text-mut sm:flex">{['Home','Features','Technology','About'].map(n=><a key={n} href={n==='Home'?'#top':'#'+n.toLowerCase()} className="hover:text-ink">{n}</a>)}</nav></header>
  <section id="top" className="mx-auto grid max-w-6xl items-center gap-8 px-6 py-14 md:grid-cols-[1.3fr_1fr]">
   <div><h1 className="font-display text-4xl font-bold leading-tight md:text-6xl">See the Cancer Prediction. Understand the Biology.</h1>
    <p className="mt-5 max-w-xl text-mut">OncoLens is a research workspace for AI-powered breast cancer molecular subtype classification. Train models on gene expression data, then trace every prediction back to the genes behind it.</p>
    <div className="mt-8 flex flex-wrap gap-3"><Link to="/app"><Btn>Launch Research Workspace<ArrowRight size={16}/></Btn></Link><a href="#features"><Btn v="ghost">Explore Features</Btn></a></div></div>
   <div className="flex justify-center"><Helix/></div></section>
  <section id="features" className="mx-auto max-w-6xl px-6 py-10"><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
   {F.map(([I,t,d])=><Card key={t}><I className="mb-3 text-cyan"/><h3 className="font-display font-bold">{t}</h3><p className="mt-1 text-sm text-mut">{d}</p></Card>)}</div></section>
  <section id="technology" className="mx-auto max-w-6xl px-6 py-10"><h2 className="mb-4 font-display text-2xl font-bold">Technology</h2>
   <div className="flex flex-wrap gap-2">{['React 19','TypeScript','Vite','Tailwind CSS','Framer Motion','Recharts','Python FastAPI (your backend)','scikit-learn','SHAP'].map(x=><span key={x} className="rounded-full border border-line/15 px-4 py-1.5 text-sm">{x}</span>)}</div></section>
  <footer id="about" className="mx-auto max-w-6xl px-6 py-12 text-xs text-mut"><FlaskConical size={14} className="mb-2 inline"/> OncoLens is an academic research tool. It is not a medical device and must not be used for diagnosis or treatment decisions.</footer></div>;
}
