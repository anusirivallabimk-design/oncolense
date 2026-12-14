import type * as T from '../types';
export const API_BASE=(import.meta.env.VITE_API_BASE_URL as string|undefined)??'http://localhost:8000';
async function req<R>(path:string,init?:RequestInit):Promise<R>{
  let res:Response;
  try{res=await fetch(API_BASE+path,init);}catch{throw new Error(`Cannot reach API at ${API_BASE}. Check VITE_API_BASE_URL and that the backend is running.`);}
  if(!res.ok)throw new Error(`API ${res.status} ${res.statusText} on ${path}`);
  return res.json() as Promise<R>;
}
const post=<R,>(p:string,b:unknown)=>req<R>(p,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
export const api={
  health:()=>req<T.Health>('/api/health'),
  datasetSummary:()=>req<T.DatasetSummary>('/api/dataset/summary'),
  preprocess:(p:T.PreprocessParams)=>post<T.PreprocessResult>('/api/dataset/preprocess',p),
  upload:(f:File)=>{const fd=new FormData();fd.append('file',f);return req<{message?:string}>('/api/dataset/upload',{method:'POST',body:fd});},
  train:(b:T.TrainRequest)=>post<{id:string}>('/api/models/train',b),
  trainStatus:(id:string)=>req<T.TrainStatus>(`/api/models/train/status/${id}`),
  compare:()=>req<T.CompareResult>('/api/models/compare'),
  metrics:()=>req<unknown>('/api/models/metrics'),
  predict:(b:{sample_id:string;model:string})=>post<T.Prediction>('/api/predict',b),
  testSamples:()=>req<T.TestSample[]>('/api/predict/test-samples'),
  explainGlobal:()=>req<T.ShapGlobal>('/api/explain/global'),
  explain:(b:{sample_id:string;model:string})=>post<T.ShapLocal>('/api/explain',b),
  biomarkers:()=>req<T.Biomarker[]>('/api/biomarkers'),
  biomarkersCsvUrl:()=>API_BASE+'/api/biomarkers/export-csv',
  pca:()=>req<unknown>('/api/visualizations/pca'),
  heatmap:()=>req<unknown>('/api/visualizations/heatmap'),
  generateReport:()=>post<T.Report>('/api/reports/generate',{}),
  latestReport:()=>req<T.Report>('/api/reports/latest'),
};
