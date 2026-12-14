import {useEffect,useMemo,useRef,useState} from 'react';
import {Link} from 'react-router-dom';
import {Bar,BarChart,Cell,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis,Legend} from 'recharts';
import {Users,Dna,Filter,Trophy,Upload,Play,Download,ExternalLink,FileText,Search} from 'lucide-react';
import {api,API_BASE} from '../services/api';import {S} from '../data/sample';import {useApp,useData} from '../context';
import {Btn,Card,COLORS,DataState,Empty,PageHead,Stat,pct,tip} from '../components/ui';
import type {ModelKey,Prediction,ShapLocal,TrainStatus,PreprocessResult,Report} from '../types';
const dist=(d:Record<string,number>)=>Object.entries(d).map(([name,value])=>({name,value}));
const MODELS=[['Logistic Regression','logistic_regression'],['SVM','svm'],['Random Forest','random_forest']] as const;
const best=(c:{models:{model:string;f1:number}[];best_model?:string})=>c.best_model??[...c.models].sort((a,b)=>b.f1-a.f1)[0]?.model??'—';
const SubPie=({d}:{d:Record<string,number>})=><div className="h-64"><ResponsiveContainer><PieChart><Pie data={dist(d)} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3} stroke="none">
 {dist(d).map(x=><Cell key={x.name} fill={COLORS[x.name]??'#94A3B8'}/>)}</Pie><Tooltip {...tip}/><Legend/></PieChart></ResponsiveContainer></div>;

export function Overview(){
 const ds=useData(api.datasetSummary,S.dataset);const cmp=useData(api.compare,S.compare);const {log}=useApp();
 const m=cmp.data?.models.find(x=>x.model===(cmp.data&&best(cmp.data)));
 return <><PageHead title="Overview Dashboard" sub="Research command center."/>
  <DataState st={ds}>{d=><div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
   <Stat label="Total samples" value={d.total_samples} icon={<Users size={18}/>}/><Stat label="Total genes" value={d.total_genes} icon={<Dna size={18}/>}/>
   <Stat label="Preprocessing" value={d.preprocessed?'Done':'Pending'} icon={<Filter size={18}/>}/>
   <Stat label="Best model" value={<>{cmp.data?best(cmp.data):'—'}<div className="text-xs font-normal text-mut">{m?`Acc ${pct(m.accuracy)} · F1 ${pct(m.f1)}`:cmp.error?'Metrics unavailable':''}</div></>} icon={<Trophy size={18}/>}/></div>}</DataState>
  <div className="mt-4 grid gap-4 lg:grid-cols-2">
   <Card><h3 className="mb-2 font-medium">Subtype distribution</h3><DataState st={ds}>{d=><SubPie d={d.subtype_distribution}/>}</DataState></Card>
   <Card><h3 className="mb-2 font-medium">Recent activity (this session)</h3>{log.length?log.slice(0,6).map((l,i)=><p key={i} className="border-t border-line/10 py-2 text-sm"><span className="text-mut">{l.t}</span> {l.msg}</p>):<p className="text-sm text-mut">No actions yet. Use a quick action below.</p>}</Card></div>
  <div className="mt-4 flex flex-wrap gap-3">{[['Explore dataset','/app/dataset'],['Train models','/app/training'],['Predict a sample','/app/predict'],['Discover biomarkers','/app/biomarkers']].map(([l,to])=><Link key={to} to={to}><Btn v="ghost">{l}</Btn></Link>)}</div></>;
}

export function Dataset(){
 const ds=useData(api.datasetSummary,S.dataset);const sm=useData(api.testSamples,S.samples);const {guard,confirm,toast}=useApp();
 const [q,setQ]=useState('');const [sub,setSub]=useState('All');const f=useRef<HTMLInputElement>(null);
 const rows=(sm.data??[]).filter(r=>r.id.toLowerCase().includes(q.toLowerCase())&&(sub==='All'||r.actual===sub));
 const up=async(file?:File)=>{if(!file||guard())return;if(!await confirm(`Upload ${file.name} to the backend?`))return;
  try{await api.upload(file);toast('Dataset uploaded','ok');ds.retry()}catch(e){toast((e as Error).message,'err')}};
 return <><PageHead title="Dataset Explorer" sub="Dataset statistics, upload and sample browser."><input ref={f} type="file" hidden onChange={e=>up(e.target.files?.[0])}/><Btn onClick={()=>f.current?.click()}><Upload size={16}/>Upload dataset</Btn></PageHead>
  <div className="grid gap-4 lg:grid-cols-2"><Card><DataState st={ds}>{d=><><div className="grid grid-cols-3 gap-3 text-center">{[['Samples',d.total_samples],['Genes',d.total_genes],['Processed',d.preprocessed?'Ready':'Not yet']].map(([k,v])=><div key={k}><div className="text-xs text-mut">{k}</div><div className="font-display text-xl font-bold">{v}</div></div>)}</div><SubPie d={d.subtype_distribution}/></>}</DataState></Card>
   <Card><div className="mb-3 flex gap-2"><div className="relative flex-1"><Search size={14} className="absolute left-3 top-3 text-mut"/><input className="w-full pl-9" placeholder="Search sample ID" value={q} onChange={e=>setQ(e.target.value)}/></div>
    <select value={sub} onChange={e=>setSub(e.target.value)}>{['All',...Object.keys(COLORS)].map(x=><option key={x}>{x}</option>)}</select></div>
    <DataState st={sm}>{()=>rows.length?<table className="w-full text-sm"><thead className="text-left text-mut"><tr><th className="py-1">Sample</th><th>Actual subtype</th></tr></thead><tbody>{rows.map(r=><tr key={r.id} className="border-t border-line/10"><td className="py-2">{r.id}</td><td>{r.actual??'—'}</td></tr>)}</tbody></table>:<Empty msg="No samples match the filter."/>}</DataState></Card></div></>;
}

export function Preprocessing(){
 const {guard,confirm,toast,preview}=useApp();const [p,setP]=useState({variance_threshold:0.1,exclude_pam50:false,top_k_features:500});
 const [run,setRun]=useState(false);const [r,setR]=useState<PreprocessResult|null>(preview?S.pre:null);
 useEffect(()=>{if(preview)setR(S.pre)},[preview]);
 const go=async()=>{if(guard()||!await confirm('Run preprocessing with these settings?'))return;setRun(true);
  try{setR(await api.preprocess(p));toast('Preprocessing finished','ok')}catch(e){toast((e as Error).message,'err')}finally{setRun(false)}};
 return <><PageHead title="Genomic Preprocessing" sub="Configure filtering and feature selection."/>
  <div className="grid gap-4 lg:grid-cols-2"><Card className="space-y-4">
   <label className="block text-sm">Variance threshold: <b>{p.variance_threshold}</b><input type="range" min={0} max={1} step={0.05} value={p.variance_threshold} onChange={e=>setP({...p,variance_threshold:+e.target.value})} className="w-full accent-accent !p-0"/></label>
   <label className="block text-sm">Top-K features: <b>{p.top_k_features}</b><input type="range" min={50} max={5000} step={50} value={p.top_k_features} onChange={e=>setP({...p,top_k_features:+e.target.value})} className="w-full accent-accent !p-0"/></label>
   <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={p.exclude_pam50} onChange={e=>setP({...p,exclude_pam50:e.target.checked})} className="accent-accent"/>Exclude PAM50 signature genes</label>
   <Btn onClick={go} disabled={run}><Play size={16}/>{run?'Running…':'Run preprocessing'}</Btn>
   {run&&<div className="h-1.5 overflow-hidden rounded bg-line/10"><div className="h-full w-1/3 animate-pulse rounded bg-accent"/></div>}</Card>
   <Card><h3 className="mb-3 font-medium">Before and after</h3>{r?.before&&r.after?<div className="grid grid-cols-2 gap-3 text-sm">{(['before','after'] as const).map(k=><div key={k} className="rounded-xl bg-line/5 p-3"><div className="capitalize text-mut">{k}</div><div>Samples: {r[k]!.samples}</div><div>Genes: {r[k]!.genes}</div></div>)}</div>:<Empty msg="Run preprocessing to see statistics from your backend."/>}
   {r?.message&&<p className="mt-3 text-xs text-mut">{r.message}</p>}</Card></div></>;
}

export function Training(){
 const {guard,confirm,toast}=useApp();const [sel,setSel]=useState<ModelKey[]>(['random_forest']);const [ts,setTs]=useState(0.2);
 const [prm,setPrm]=useState({lr_C:1,svm_kernel:'rbf',rf_estimators:200});const [st,setSt]=useState<TrainStatus|null>(null);const [id,setId]=useState('');
 useEffect(()=>{if(!id)return;const i=setInterval(async()=>{try{const s=await api.trainStatus(id);setSt(s);if(s.state==='done'||s.state==='failed'){clearInterval(i);toast(`Training ${s.state}`,s.state==='done'?'ok':'err')}}catch(e){clearInterval(i);toast((e as Error).message,'err')}},1500);return()=>clearInterval(i)},[id]);
 const go=async()=>{if(guard()||!sel.length||!await confirm('Start training the selected models?'))return;try{setSt(null);setId((await api.train({models:sel,test_size:ts,params:prm})).id)}catch(e){toast((e as Error).message,'err')}};
 return <><PageHead title="Model Training Lab" sub="Configure and train classifiers on your backend."/>
  <div className="grid gap-4 lg:grid-cols-2"><Card className="space-y-4">
   {MODELS.map(([l,k])=><label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" className="accent-accent" checked={sel.includes(k)} onChange={e=>setSel(e.target.checked?[...sel,k]:sel.filter(x=>x!==k))}/>{l}</label>)}
   <div className="grid grid-cols-2 gap-3 text-sm"><label>Test size<input type="number" step={0.05} min={0.1} max={0.5} value={ts} onChange={e=>setTs(+e.target.value)} className="w-full"/></label>
    <label>LR C<input type="number" step={0.1} value={prm.lr_C} onChange={e=>setPrm({...prm,lr_C:+e.target.value})} className="w-full"/></label>
    <label>SVM kernel<select value={prm.svm_kernel} onChange={e=>setPrm({...prm,svm_kernel:e.target.value})} className="w-full">{['rbf','linear','poly'].map(k=><option key={k}>{k}</option>)}</select></label>
    <label>RF trees<input type="number" step={50} value={prm.rf_estimators} onChange={e=>setPrm({...prm,rf_estimators:+e.target.value})} className="w-full"/></label></div>
   <Btn onClick={go} disabled={!sel.length}><Play size={16}/>Start training</Btn></Card>
   <Card><h3 className="mb-2 font-medium">Progress and logs</h3>{st?<><div className="mb-2 text-sm">Status: <b>{st.state}</b></div><div className="h-2 rounded bg-line/10"><div className="h-full rounded bg-gradient-to-r from-accent to-cyan" style={{width:`${st.progress}%`}}/></div>
    <pre className="mt-3 max-h-60 overflow-auto rounded-xl bg-bg/60 p-3 text-xs text-mut">{st.logs.join('\n')||'No log output.'}</pre></>:<Empty msg="No training run yet."/>}</Card></div></>;
}

export function Comparison(){
 const c=useData(api.compare,S.compare);
 return <><PageHead title="Model Comparison" sub="Metrics and confusion matrices from the comparison endpoint."/>
  <DataState st={c} empty="No trained models to compare.">{d=>{const b=best(d);return <>
   <Card><div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-mut"><tr><th className="py-1">Model</th><th>Accuracy</th><th>Precision</th><th>Recall</th><th>F1</th></tr></thead><tbody>
    {d.models.map(m=><tr key={m.model} className={`border-t border-line/10 ${m.model===b?'text-ok':''}`}><td className="py-2 font-medium">{m.model}{m.model===b&&' ★ best'}</td><td>{pct(m.accuracy)}</td><td>{pct(m.precision)}</td><td>{pct(m.recall)}</td><td>{pct(m.f1)}</td></tr>)}</tbody></table></div></Card>
   <Card className="mt-4"><div className="h-64"><ResponsiveContainer><BarChart data={d.models}><XAxis dataKey="model" stroke="#94A3B8"/><YAxis domain={[0,1]} stroke="#94A3B8"/><Tooltip {...tip}/><Legend/>
    <Bar dataKey="accuracy" fill="#8B5CF6" radius={4}/><Bar dataKey="precision" fill="#22D3EE" radius={4}/><Bar dataKey="recall" fill="#22C55E" radius={4}/><Bar dataKey="f1" fill="#F59E0B" radius={4}/></BarChart></ResponsiveContainer></div></Card>
   <div className="mt-4 grid gap-4 md:grid-cols-3">{d.models.filter(m=>m.confusion_matrix).map(m=>{const cm=m.confusion_matrix!;const mx=Math.max(...cm.flat(),1);return <Card key={m.model}><h4 className="mb-2 text-sm font-medium">{m.model}: confusion matrix</h4>
    <div className="grid gap-1" style={{gridTemplateColumns:`repeat(${cm.length},1fr)`}}>{cm.flat().map((v,i)=><div key={i} className="grid h-10 place-items-center rounded text-xs" style={{background:`rgb(139 92 246/${.1+.8*v/mx})`}}>{v}</div>)}</div>
    <p className="mt-2 text-xs text-mut">Rows: actual · Columns: predicted{d.labels?` (${d.labels.join(', ')})`:''}</p></Card>})}</div></>}}</DataState></>;
}

function SamplePick({onPick}:{onPick:(id:string,model:string)=>void;}){
 const sm=useData(api.testSamples,S.samples);const [id,setId]=useState('');const [model,setModel]=useState('random_forest');
 return <Card className="flex flex-wrap items-end gap-3"><DataState st={sm} empty="No test samples returned.">{d=><>
  <label className="text-sm">Sample<select value={id} onChange={e=>setId(e.target.value)} className="block"><option value="">Select…</option>{d.map(s=><option key={s.id}>{s.id}</option>)}</select></label>
  <label className="text-sm">Model<select value={model} onChange={e=>setModel(e.target.value)} className="block">{MODELS.map(([l,k])=><option key={k} value={k}>{l}</option>)}</select></label>
  <Btn disabled={!id} onClick={()=>onPick(id,model)}><Play size={16}/>Run</Btn></>}</DataState></Card>;
}

export function Predict(){
 const {guard,toast,preview}=useApp();const [r,setR]=useState<Prediction|null>(null);
 useEffect(()=>{setR(preview?S.pred:null)},[preview]);
 const go=async(id:string,model:string)=>{if(guard())return;try{setR(await api.predict({sample_id:id,model}))}catch(e){toast((e as Error).message,'err')}};
 return <><PageHead title="Cancer Subtype Prediction"/><SamplePick onPick={go}/>
  {r?<div className="mt-4 grid gap-4 lg:grid-cols-2"><Card><div className="text-sm text-mut">Predicted subtype</div><div className="font-display text-3xl font-bold" style={{color:COLORS[r.subtype]}}>{r.subtype}</div>
   <div className="mt-1 text-sm">Confidence: <b>{pct(r.confidence)}</b>{r.actual&&<> · Actual: <b>{r.actual}</b> {r.actual===r.subtype?'(match)':'(mismatch)'}</>}</div>
   {r.top_genes&&<div className="mt-4 text-sm"><div className="mb-1 text-mut">Top contributing genes</div>{r.top_genes.map(g=><div key={g.gene} className="flex justify-between border-t border-line/10 py-1"><span>{g.gene}</span><span className={g.contribution>=0?'text-ok':'text-red-400'}>{g.contribution.toFixed(3)}</span></div>)}</div>}</Card>
   <Card><h3 className="mb-2 font-medium">Probability distribution</h3><div className="h-56"><ResponsiveContainer><BarChart data={dist(r.probabilities)}><XAxis dataKey="name" stroke="#94A3B8"/><YAxis domain={[0,1]} stroke="#94A3B8"/><Tooltip {...tip}/><Bar dataKey="value" radius={6}>{dist(r.probabilities).map(x=><Cell key={x.name} fill={COLORS[x.name]??'#94A3B8'}/>)}</Bar></BarChart></ResponsiveContainer></div></Card></div>
  :<div className="mt-4"><Empty msg="Pick a sample and model, then run a prediction."/></div>}</>;
}

export function Shap(){
 const g=useData(api.explainGlobal,S.shapG);const {guard,toast,preview}=useApp();const [l,setL]=useState<ShapLocal|null>(null);
 useEffect(()=>{setL(preview?S.shapL:null)},[preview]);
 const go=async(id:string,model:string)=>{if(guard())return;try{setL(await api.explain({sample_id:id,model}))}catch(e){toast((e as Error).message,'err')}};
 const loc=l?[...l.contributions].sort((a,b)=>Math.abs(b.value)-Math.abs(a.value)):[];
 return <><PageHead title="SHAP Explainability Studio" sub="Global importance and per-sample gene contributions."/>
  <Card><h3 className="mb-2 font-medium">Global feature importance</h3><DataState st={g}>{d=><div className="h-72"><ResponsiveContainer><BarChart data={d.features} layout="vertical"><XAxis type="number" stroke="#94A3B8"/><YAxis type="category" dataKey="gene" width={70} stroke="#94A3B8"/><Tooltip {...tip}/><Bar dataKey="importance" fill="#8B5CF6" radius={4}/></BarChart></ResponsiveContainer></div>}</DataState></Card>
  <div className="mt-4"><SamplePick onPick={go}/></div>
  <Card className="mt-4"><h3 className="mb-2 font-medium">Local explanation (positive in green, negative in red){l?.base_value!==undefined&&<span className="ml-2 text-xs text-mut">base value {l.base_value}</span>}</h3>
   {l?<div style={{height:Math.max(180,loc.length*34)}}><ResponsiveContainer><BarChart data={loc} layout="vertical"><XAxis type="number" stroke="#94A3B8"/><YAxis type="category" dataKey="gene" width={70} stroke="#94A3B8"/><Tooltip {...tip}/><Bar dataKey="value" radius={4}>{loc.map(x=><Cell key={x.gene} fill={x.value>=0?'#22C55E':'#F87171'}/>)}</Bar></BarChart></ResponsiveContainer></div>:<Empty msg="Select a sample to explain."/>}</Card></>;
}

export function Biomarkers(){
 const b=useData(api.biomarkers,S.bio);const {toast}=useApp();const [q,setQ]=useState('');const [sub,setSub]=useState('All');const [k,setK]=useState<'importance'|'f_statistic'|'p_value'>('importance');
 const rows=useMemo(()=>(b.data??[]).filter(r=>r.gene.toLowerCase().includes(q.toLowerCase())&&(sub==='All'||r.subtype===sub)).sort((x,y)=>k==='p_value'?x.p_value-y.p_value:y[k]-x[k]),[b.data,q,sub,k]);
 const csv=()=>{const h='gene,subtype,importance,f_statistic,p_value,function';const body=rows.map(r=>[r.gene,r.subtype,r.importance,r.f_statistic,r.p_value,`"${r.function??''}"`].join(','));
  const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([[h,...body].join('\n')],{type:'text/csv'}));a.download='biomarkers.csv';a.click();toast('CSV exported (current view)','ok')};
 return <><PageHead title="Biomarker Discovery" sub="Candidate genes ranked by importance."><Btn onClick={csv} disabled={!rows.length}><Download size={16}/>Export CSV</Btn></PageHead>
  <Card><div className="mb-3 flex flex-wrap gap-2"><input placeholder="Search gene" value={q} onChange={e=>setQ(e.target.value)}/><select value={sub} onChange={e=>setSub(e.target.value)}>{['All',...Object.keys(COLORS)].map(x=><option key={x}>{x}</option>)}</select>
   <select value={k} onChange={e=>setK(e.target.value as typeof k)}><option value="importance">Sort: importance</option><option value="f_statistic">Sort: F-statistic</option><option value="p_value">Sort: p-value</option></select></div>
   <DataState st={b} empty="No biomarkers returned.">{()=>rows.length?<div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-mut"><tr><th className="py-1">Gene</th><th>Subtype</th><th>Importance</th><th>F</th><th>p-value</th><th>Function</th><th>Links</th></tr></thead><tbody>
    {rows.map(r=><tr key={r.gene} className="border-t border-line/10"><td className="py-2 font-medium">{r.gene}</td><td style={{color:COLORS[r.subtype]}}>{r.subtype}</td><td>{r.importance.toFixed(3)}</td><td>{r.f_statistic.toFixed(1)}</td><td>{r.p_value.toExponential(1)}</td><td className="text-mut">{r.function}</td>
     <td className="space-x-2 whitespace-nowrap"><a className="text-cyan hover:underline" target="_blank" rel="noreferrer" href={`https://www.ncbi.nlm.nih.gov/gene/?term=${r.gene}`}>NCBI<ExternalLink size={11} className="ml-0.5 inline"/></a><a className="text-cyan hover:underline" target="_blank" rel="noreferrer" href={`https://www.genecards.org/cgi-bin/carddisp.pl?gene=${r.gene}`}>GeneCards<ExternalLink size={11} className="ml-0.5 inline"/></a></td></tr>)}</tbody></table></div>:<Empty msg="No genes match the filters."/>}</DataState></Card></>;
}

export function Reports(){
 const l=useData(api.latestReport,S.report);const {guard,confirm,toast}=useApp();const [busy,setBusy]=useState(false);const [r,setR]=useState<Report|null>(null);
 const go=async()=>{if(guard()||!await confirm('Generate a new research report?'))return;setBusy(true);try{setR(await api.generateReport());toast('Report generated','ok');l.retry()}catch(e){toast((e as Error).message,'err')}finally{setBusy(false)}};
 return <><PageHead title="Research Reports" sub="Generate and review reports."><Btn onClick={go} disabled={busy}><FileText size={16}/>{busy?'Generating…':'Generate report'}</Btn></PageHead>
  <DataState st={l} empty="No report generated yet.">{d0=>{const d=r??d0;return <Card><div className="text-xs text-mut">{d.id} · {new Date(d.created_at).toLocaleString()}</div><p className="mt-2 whitespace-pre-wrap text-sm">{d.summary??'No summary text returned.'}</p>
   {d.url&&<a href={d.url.startsWith('http')?d.url:API_BASE+d.url} className="mt-4 inline-block text-cyan hover:underline">Download report</a>}</Card>}}</DataState></>;
}

export function About(){
 const T=[['Overview','OncoLens classifies breast cancer molecular subtypes (LumA, LumB, Basal, HER2) from gene expression and explains predictions at gene level.'],
  ['Architecture','This React frontend talks to a Python FastAPI backend over REST. The base URL is set with VITE_API_BASE_URL. No backend is included here.'],
  ['Methodology','Preprocessing (variance filtering, optional PAM50 exclusion, feature selection), three classifiers (Logistic Regression, SVM, Random Forest), SHAP explanations and ANOVA-based biomarker ranking.'],
  ['Disclaimer','Academic research use only. Not a medical device. Not for diagnosis or treatment decisions.']];
 return <><PageHead title="About OncoLens"/><div className="grid gap-4 md:grid-cols-2">{T.map(([t,d])=><Card key={t}><h3 className="font-display font-bold">{t}</h3><p className="mt-1 text-sm text-mut">{d}</p></Card>)}</div></>;
}
