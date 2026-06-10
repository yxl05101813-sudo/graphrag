import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './layout/AppLayout';
import Dashboard from './pages/Dashboard';
import UploadPage from './pages/Upload';
import ExtractPage from './pages/Extract';
import GraphPage from './pages/Graph';
import QueryPage from './pages/Query';
import PipelinePage from './pages/Pipeline';
import HistoryPage from './pages/History';
import SettingsPage from './pages/Settings';

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/upload" element={<UploadPage />} />
          <Route path="/extract" element={<ExtractPage />} />
          <Route path="/graph" element={<GraphPage />} />
          <Route path="/query" element={<QueryPage />} />
          <Route path="/pipeline" element={<PipelinePage />} />
          <Route path="/history" element={<HistoryPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
      </Routes>
    </BrowserRouter>
  );
}
