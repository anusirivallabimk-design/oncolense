import {useEffect,useState} from 'react';
import {NavLink,Outlet,useLocation,useNavigate,Link} from 'react-router-dom';
import {motion} from 'framer-motion';
import {LayoutDashboard,Database,Filter,FlaskConical,GitCompare,Crosshair,Sparkles,Dna,FileText,Info,Bell,Search,Sun,Moon,Menu,ChevronsLeft,ChevronsRight,User} from 'lucide-react';
import {useApp} from '../context';import {api,API_BASE} from '../services/api';
export const NAV=[
 {to:'/app',label:'Overview Dashboard',icon:LayoutDashboard},{to:'/app/dataset',label:'Dataset Explorer',icon:Database},
 {to:'/app/preprocessing',label:'Genomic Preprocessing',icon:Filter},{to:'/app/training',label:'Model Training Lab',icon:FlaskConical},
 {to:'/app/comparison',label:'Model Comparison',icon:GitCompare},{to:'/app/predict',label:'Cancer Subtype Prediction',icon:Crosshair},
 {to:'/app/shap',label:'SHAP Explainability Studio',icon:Sparkles},{to:'/app/biomarkers',label:'Biomarker Discovery',icon:Dna},
 {to:'/app/reports',label:'Research Reports',icon:FileText},{to:'/app/about',label:'About OncoLens',icon:Info}];
export default function Layout(){
 const {preview,setPreview,theme,toggleTheme,log}=useApp();const nav=useNavigate();const loc=useLocation();
 const [col,setCol]=useState(false);const [drawer,setDrawer]=useState(false);const [q,setQ]=useState('');
 const [panel,setPanel]=useState<''|'n'|'u'>('');const [api_ok,setOk]=useState<boolean|null>(null);
 useEffect(()=>{setDrawer(false);setPanel('')},[loc.pathname]);
 useEffect(()=>{if(preview){setOk(null);return}let on=true;const f=()=>api.health().then(()=>on&&setOk(true)).catch(()=>on&&setOk(false));f();const i=setInterval(f,15000);return()=>{on=false;clearInterval(i)}},[preview]);
 const hits=q?NAV.filter(n=>n.label.toLowerCase().includes(q.toLowerCase())):[];
 const side=(
  <nav className="flex h-full flex-col gap-1 p-3">
   <Link to="/" className="mb-4 flex items-center gap-2 px-2 font-display text-lg font-bold"><Dna className="text-accent"/>{!col&&'OncoLens'}</Link>
   {NAV.map(n=><NavLink key={n.to} to={n.to} end={n.to==='/app'} title={n.label} className={({isActive})=>`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition ${isActive?'bg-accent/15 text-ink ring-1 ring-accent/40':'text-mut hover:bg-line/5 hover:text-ink'}`}>
    <n.icon size={18} className="shrink-0"/>{!col&&<span className="truncate">{n.label}</span>}</NavLink>)}
   <button onClick={()=>setCol(!col)} className="mt-auto hidden items-center gap-3 rounded-xl px-3 py-2 text-sm text-mut hover:bg-line/5 md:flex" aria-label="Collapse sidebar">{col?<ChevronsRight size={18}/>:<><ChevronsLeft size={18}/>Collapse</>}</button>
  </nav>);
 const pill=preview?['Sample preview','bg-amber-500/15 text-amber-400']:api_ok===null?['Checking API…','bg-line/10 text-mut']:api_ok?['API reachable','bg-ok/15 text-ok']:['API unreachable','bg-red-500/15 text-red-400'];
 return <div className="min-h-screen">
  <aside className={`fixed inset-y-0 left-0 z-40 hidden border-r border-line/10 bg-side transition-[width] md:block ${col?'w-[72px]':'w-64'}`}>{side}</aside>
  {drawer&&<div className="fixed inset-0 z-50 md:hidden"><div className="absolute inset-0 bg-black/60" onClick={()=>setDrawer(false)}/><aside className="relative h-full w-64 bg-side">{side}</aside></div>}
  <div className={`transition-[padding] ${col?'md:pl-[72px]':'md:pl-64'}`}>
   <header className="sticky top-0 z-30 flex items-center gap-3 border-b border-line/10 bg-bg/80 px-4 py-3 backdrop-blur">
    <button className="md:hidden" onClick={()=>setDrawer(true)} aria-label="Open menu"><Menu/></button>
    <div className="relative max-w-sm flex-1"><Search size={16} className="absolute left-3 top-3 text-mut"/>
     <input value={q} onChange={e=>setQ(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&hits[0]){nav(hits[0].to);setQ('')}}} placeholder="Search modules…" className="w-full pl-9" aria-label="Global search"/>
     {hits.length>0&&<div className="absolute mt-1 w-full rounded-xl border border-line/10 bg-card p-1 shadow-xl">{hits.map(h=><button key={h.to} onClick={()=>{nav(h.to);setQ('')}} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-line/5"><h.icon size={14}/>{h.label}</button>)}</div>}</div>
    <span className={`hidden rounded-full px-3 py-1 text-xs sm:inline ${pill[1]}`} title={API_BASE}>{pill[0]}</span>
    <label className="hidden items-center gap-2 text-xs text-mut lg:flex"><input type="checkbox" checked={preview} onChange={e=>setPreview(e.target.checked)} className="accent-accent"/>Sample preview</label>
    <div className="ml-auto flex items-center gap-1">
     <button onClick={toggleTheme} className="rounded-xl p-2 hover:bg-line/5" aria-label="Toggle theme">{theme==='dark'?<Sun size={18}/>:<Moon size={18}/>}</button>
     <div className="relative"><button onClick={()=>setPanel(panel==='n'?'':'n')} className="relative rounded-xl p-2 hover:bg-line/5" aria-label="Notifications"><Bell size={18}/>{log.length>0&&<span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-cyan"/>}</button>
      {panel==='n'&&<div className="absolute right-0 mt-2 w-72 rounded-xl border border-line/10 bg-card p-3 shadow-xl"><p className="mb-2 text-sm font-medium">Notifications</p>{log.length?log.map((l,i)=><p key={i} className="border-t border-line/10 py-2 text-xs text-mut"><b className="text-ink">{l.t}</b> {l.msg}</p>):<p className="text-xs text-mut">Nothing yet.</p>}</div>}</div>
     <div className="relative"><button onClick={()=>setPanel(panel==='u'?'':'u')} className="rounded-xl p-2 hover:bg-line/5" aria-label="Profile"><User size={18}/></button>
      {panel==='u'&&<div className="absolute right-0 mt-2 w-48 rounded-xl border border-line/10 bg-card p-2 text-sm shadow-xl"><p className="px-3 py-2 text-mut">Researcher (local)</p><Link to="/app/about" className="block rounded-lg px-3 py-2 hover:bg-line/5">About</Link><Link to="/" className="block rounded-lg px-3 py-2 hover:bg-line/5">Landing page</Link></div>}</div>
    </div></header>
   {preview&&<div className="border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-400">SAMPLE PREVIEW: values shown are placeholders for layout only, not research results. Turn it off to call the API at {API_BASE}.</div>}
   <motion.main key={loc.pathname} initial={{opacity:0}} animate={{opacity:1}} className="mx-auto max-w-7xl p-4 md:p-8"><Outlet/></motion.main>
  </div></div>;
}
