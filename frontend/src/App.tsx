import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './layout/AppLayout';
import Dashboard from './pages/Dashboard';
import UploadPage from './pages/Upload';
import GraphPage from './pages/Graph';
import QueryPage from './pages/Query';
import SettingsPage from './pages/Settings';

// 以下页面已从导航移除，保留以备后用：
// import ExtractPage from './pages/Extract';
// import PipelinePage from './pages/Pipeline';
// import HistoryPage from './pages/History';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="/graph" element={<GraphPage />} />
          <Route path="/query" element={<QueryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
