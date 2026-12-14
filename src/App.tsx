import {BrowserRouter,Routes,Route,Navigate} from 'react-router-dom';
import {AppProvider} from './context';import Layout from './components/Layout';
import Landing from './pages/Landing';
import {Overview,Dataset,Preprocessing,Training,Comparison,Predict,Shap,Biomarkers,Reports,About} from './pages/Modules';
export default function App(){return <BrowserRouter><AppProvider><Routes>
 <Route path="/" element={<Landing/>}/>
 <Route path="/app" element={<Layout/>}>
  <Route index element={<Overview/>}/><Route path="dataset" element={<Dataset/>}/><Route path="preprocessing" element={<Preprocessing/>}/>
  <Route path="training" element={<Training/>}/><Route path="comparison" element={<Comparison/>}/><Route path="predict" element={<Predict/>}/>
  <Route path="shap" element={<Shap/>}/><Route path="biomarkers" element={<Biomarkers/>}/><Route path="reports" element={<Reports/>}/><Route path="about" element={<About/>}/>
 </Route><Route path="*" element={<Navigate to="/"/>}/></Routes></AppProvider></BrowserRouter>}
