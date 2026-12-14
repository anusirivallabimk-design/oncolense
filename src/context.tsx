import {createContext,useContext,useEffect,useState,useCallback,useRef,ReactNode} from 'react';
type Kind='ok'|'err'|'info';
interface Toast{id:number;kind:Kind;msg:string}
interface Ctx{preview:boolean;setPreview:(b:boolean)=>void;theme:'dark'|'light';toggleTheme:()=>void;
 toast:(m:string,k?:Kind)=>void;log:{t:string;msg:string}[];confirm:(m:string)=>Promise<boolean>;guard:()=>boolean}
const C=createContext<Ctx>(null!);
export const useApp=()=>useContext(C);
const ls=(k:string,d:string)=>{try{return localStorage.getItem(k)??d}catch{return d}};
export function AppProvider({children}:{children:ReactNode}){
 const [preview,setP]=useState(ls('ol-preview','1')==='1');
 const [theme,setT]=useState<'dark'|'light'>(ls('ol-theme','dark')==='light'?'light':'dark');
 const [toasts,setToasts]=useState<Toast[]>([]);const [log,setLog]=useState<Ctx['log']>([]);
 const [dlg,setDlg]=useState<{m:string}|null>(null);const res=useRef<(b:boolean)=>void>();
 useEffect(()=>{document.documentElement.classList.toggle('dark',theme==='dark');try{localStorage.setItem('ol-theme',theme)}catch{}},[theme]);
 const setPreview=(b:boolean)=>{setP(b);try{localStorage.setItem('ol-preview',b?'1':'0')}catch{}};
 const toast=useCallback((msg:string,kind:Kind='info')=>{const id=Date.now()+Math.random();setToasts(t=>[...t,{id,kind,msg}]);
  setLog(l=>[{t:new Date().toLocaleTimeString(),msg},...l].slice(0,30));setTimeout(()=>setToasts(t=>t.filter(x=>x.id!==id)),4000)},[]);
 const confirm=(m:string)=>new Promise<boolean>(r=>{res.current=r;setDlg({m})});
 const close=(b:boolean)=>{res.current?.(b);setDlg(null)};
 const guard=()=>{if(preview)toast('Sample preview is on. Turn it off in the top bar to call your API.','info');return preview};
 return <C.Provider value={{preview,setPreview,theme,toggleTheme:()=>setT(t=>t==='dark'?'light':'dark'),toast,log,confirm,guard}}>
  {children}
  <div className="fixed bottom-4 right-4 z-[60] space-y-2">{toasts.map(t=><div key={t.id} role="status" className={`rounded-xl border px-4 py-3 text-sm shadow-xl backdrop-blur bg-card/90 ${t.kind==='ok'?'border-ok/50':t.kind==='err'?'border-red-500/60':'border-accent/50'}`}>{t.msg}</div>)}</div>
  {dlg&&<div className="fixed inset-0 z-[70] grid place-items-center bg-black/60 p-4"><div role="dialog" className="w-full max-w-sm rounded-2xl border border-line/10 bg-card p-6">
   <p className="mb-5 text-sm">{dlg.m}</p><div className="flex justify-end gap-2">
   <button onClick={()=>close(false)} className="rounded-xl border border-line/15 px-4 py-2 text-sm">Cancel</button>
   <button onClick={()=>close(true)} className="rounded-xl bg-accent px-4 py-2 text-sm font-medium text-white">Confirm</button></div></div></div>}
 </C.Provider>;
}
export function useData<T>(fn:()=>Promise<T>,sample:T,deps:unknown[]=[]){
 const {preview}=useApp();const [s,set]=useState<{data?:T;loading:boolean;error?:string}>({loading:!preview});const [n,setN]=useState(0);
 useEffect(()=>{if(preview){set({data:sample,loading:false});return}let on=true;set({loading:true});
  fn().then(d=>on&&set({data:d,loading:false})).catch(e=>on&&set({loading:false,error:(e as Error).message}));return()=>{on=false}},[preview,n,...deps]);
 return {...s,retry:()=>setN(x=>x+1)};
}
