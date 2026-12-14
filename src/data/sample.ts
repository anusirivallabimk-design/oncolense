// SAMPLE DATA — placeholder values for UI preview only. NOT research results.
import type * as T from '../types';
export const S={
 dataset:{total_samples:400,total_genes:2000,preprocessed:true,subtype_distribution:{LumA:150,LumB:100,Basal:90,HER2:60}} as T.DatasetSummary,
 compare:{labels:['LumA','LumB','Basal','HER2'],best_model:'Random Forest',models:[
  {model:'Logistic Regression',accuracy:.8,precision:.79,recall:.8,f1:.79,confusion_matrix:[[28,2,0,0],[4,14,1,1],[0,0,17,1],[1,2,0,9]]},
  {model:'SVM',accuracy:.82,precision:.81,recall:.82,f1:.81,confusion_matrix:[[29,1,0,0],[3,15,1,1],[0,0,17,1],[1,2,0,9]]},
  {model:'Random Forest',accuracy:.85,precision:.84,recall:.85,f1:.84,confusion_matrix:[[29,1,0,0],[2,16,1,1],[0,0,18,0],[1,1,0,10]]}]} as T.CompareResult,
 samples:[{id:'SAMPLE-001',actual:'LumA'},{id:'SAMPLE-002',actual:'Basal'},{id:'SAMPLE-003',actual:'HER2'},{id:'SAMPLE-004',actual:'LumB'}] as T.TestSample[],
 pre:{before:{samples:400,genes:2000},after:{samples:400,genes:500},message:'Sample preview'} as T.PreprocessResult,
 pred:{subtype:'LumA',confidence:.72,actual:'LumA',probabilities:{LumA:.72,LumB:.18,Basal:.04,HER2:.06},top_genes:[{gene:'ESR1',contribution:.31},{gene:'FOXA1',contribution:.22},{gene:'KRT5',contribution:-.15}]} as T.Prediction,
 shapG:{features:[{gene:'ESR1',importance:.9},{gene:'FOXA1',importance:.7},{gene:'GATA3',importance:.62},{gene:'ERBB2',importance:.5},{gene:'KRT5',importance:.44},{gene:'FOXC1',importance:.3}]} as T.ShapGlobal,
 shapL:{base_value:.25,contributions:[{gene:'ESR1',value:.31},{gene:'FOXA1',value:.22},{gene:'GATA3',value:.1},{gene:'ERBB2',value:-.08},{gene:'FOXC1',value:-.12},{gene:'KRT5',value:-.15}]} as T.ShapLocal,
 bio:[{gene:'ESR1',subtype:'LumA',importance:.9,f_statistic:310.2,p_value:1e-40,function:'Estrogen receptor alpha'},{gene:'ERBB2',subtype:'HER2',importance:.5,f_statistic:150.4,p_value:2e-25,function:'Receptor tyrosine kinase'},{gene:'KRT5',subtype:'Basal',importance:.44,f_statistic:120.9,p_value:5e-22,function:'Basal cytokeratin'},{gene:'MKI67',subtype:'LumB',importance:.3,f_statistic:60.1,p_value:3e-12,function:'Proliferation marker'}] as T.Biomarker[],
 report:{id:'sample',created_at:new Date().toISOString(),summary:'Sample preview report text. Generate a real report against your API.'} as T.Report,
};
