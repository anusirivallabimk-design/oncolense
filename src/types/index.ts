// NOTE: These shapes are ASSUMPTIONS. Align them with your FastAPI response models before integration.
export type Subtype='LumA'|'LumB'|'Basal'|'HER2';
export type ModelKey='logistic_regression'|'svm'|'random_forest';
export interface Health{status:string;version?:string}
export interface DatasetSummary{total_samples:number;total_genes:number;preprocessed:boolean;subtype_distribution:Record<string,number>}
export interface PreprocessParams{variance_threshold:number;exclude_pam50:boolean;top_k_features:number}
export interface PreprocessResult{before?:{samples:number;genes:number};after?:{samples:number;genes:number};message?:string}
export interface TrainRequest{models:ModelKey[];test_size:number;params:{lr_C:number;svm_kernel:string;rf_estimators:number}}
export interface TrainStatus{id:string;state:'queued'|'running'|'done'|'failed';progress:number;logs:string[]}
export interface ModelMetric{model:string;accuracy:number;precision:number;recall:number;f1:number;confusion_matrix?:number[][]}
export interface CompareResult{models:ModelMetric[];best_model?:string;labels?:string[]}
export interface TestSample{id:string;actual?:string}
export interface Prediction{subtype:string;confidence:number;probabilities:Record<string,number>;actual?:string;top_genes?:{gene:string;contribution:number}[]}
export interface ShapGlobal{features:{gene:string;importance:number}[]}
export interface ShapLocal{base_value?:number;contributions:{gene:string;value:number}[]}
export interface Biomarker{gene:string;subtype:string;importance:number;f_statistic:number;p_value:number;function?:string}
export interface Report{id:string;created_at:string;summary?:string;url?:string}
