import {ReactNode,ButtonHTMLAttributes} from 'react';
import {AlertTriangle,Inbox,RotateCw} from 'lucide-react';
export const COLORS:Record<string,string>={LumA:'#8B5CF6',LumB:'#22D3EE',Basal:'#F59E0B',HER2:'#EC4899'};
export const tip={contentStyle:{background:'rgb(var(--card))',border:'1px solid rgb(var(--line)/.15)',borderRadius:12,color:'rgb(var(--text))'},cursor:{fill:'rgb(var(--line)/.05)'}};
export const pct=(n:number)=>(n*100).toFixed(1)+'%';
export const Card=({children,className=''}:{children:ReactNode;className?:string})=>
 <div className={`rounded-2xl border border-line/10 bg-card/70 p-5 shadow-lg shadow-black/10 backdrop-blur transition-colors hover:border-accent/40 ${className}`}>{children}</div>;
export const PageHead=({title,sub,children}:{title:string;sub?:string;children?:ReactNode})=>
 <div className="mb-6 flex flex-wrap items-end justify-between gap-3"><div><h1 className="font-display text-2xl font-bold">{title}</h1>{sub&&<p className="mt-1 max-w-2xl text-sm text-mut">{sub}</p>}</div>{children}</div>;
export function Btn({v='primary',className='',...p}:{v?:'primary'|'ghost'}&ButtonHTMLAttributes<HTMLButtonElement>){
 return <button {...p} className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-medium transition disabled:opacity-50 ${v==='primary'?'bg-gradient-to-r from-accent to-cyan/80 text-white shadow-lg shadow-accent/20 hover:brightness-110':'border border-line/15 hover:bg-line/5'} ${className}`}/>;
}
export const Stat=({label,value,icon}:{label:string;value:ReactNode;icon:ReactNode})=>
 <Card><div className="flex items-center justify-between text-mut text-sm">{label}<span className="text-cyan">{icon}</span></div><div className="mt-2 font-display text-2xl font-bold">{value}</div></Card>;
export const Skeleton=()=><div className="space-y-3" aria-busy><div className="h-24 animate-pulse rounded-2xl bg-line/10"/><div className="h-48 animate-pulse rounded-2xl bg-line/10"/></div>;
export const Empty=({msg='No data yet.'}:{msg?:string})=><Card className="grid place-items-center py-10 text-center text-mut"><Inbox className="mb-2"/>{msg}</Card>;
export const ErrorBox=({msg,retry}:{msg:string;retry:()=>void})=><Card className="border-red-500/40"><div className="flex items-start gap-3"><AlertTriangle className="text-red-400"/><div className="flex-1 text-sm"><p className="font-medium">Request failed</p><p className="text-mut">{msg}</p></div><Btn v="ghost" onClick={retry}><RotateCw size={14}/>Retry</Btn></div></Card>;
export function DataState<T>({st,children,empty}:{st:{data?:T;loading:boolean;error?:string;retry:()=>void};children:(d:T)=>ReactNode;empty?:string}){
 if(st.loading)return <Skeleton/>;if(st.error)return <ErrorBox msg={st.error} retry={st.retry}/>;if(!st.data)return <Empty msg={empty}/>;return <>{children(st.data)}</>;
}
