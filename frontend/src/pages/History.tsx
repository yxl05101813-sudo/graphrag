import { useEffect, useState, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { FileText, Trash2, Loader2, AlertTriangle, ExternalLink } from 'lucide-react';
import { listUploads, deleteUpload, type UploadRecord } from '../api';

export default function HistoryPage() {
  const [uploads, setUploads] = useState<UploadRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState<string | null>(null);

  const fetch = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await listUploads();
      setUploads(res.data.uploads);
    } catch (e: unknown) {
      setError(e instanceof Error ? e.message : '加载失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { fetch(); }, [fetch]);

  const handleDelete = async (id: string) => {
    if (!confirm('确定要删除这条上传记录吗？（实体节点将保留在图中）')) return;
    setDeleting(id);
    try {
      await deleteUpload(id);
      setUploads(prev => prev.filter(u => u.id !== id));
    } catch (e: unknown) {
      alert(e instanceof Error ? e.message : '删除失败');
    } finally {
      setDeleting(null);
    }
  };

  const formatDate = (iso: string) => {
    try {
      return new Date(iso).toLocaleString('zh-CN', {
        year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit',
      });
    } catch {
      return iso;
    }
  };

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto">
      <h2 className="text-[28px] font-display text-ink mb-2">上传历史</h2>
      <p className="text-muted mb-8">所有已入库的文档记录</p>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 size={28} className="animate-spin text-muted-soft" />
          <span className="ml-3 text-muted">加载中...</span>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <div className="flex items-center gap-3 p-4 bg-surface-card border border-hairline rounded-card">
          <AlertTriangle size={18} className="text-error flex-shrink-0" />
          <p className="text-sm text-error flex-1">{error}</p>
          <button onClick={fetch} className="px-3 py-1.5 rounded-btn text-xs font-medium bg-surface-soft text-muted hover:text-ink">重试</button>
        </div>
      )}

      {/* Empty */}
      {!loading && !error && uploads.length === 0 && (
        <div className="text-center py-20">
          <FileText size={40} className="mx-auto text-muted-soft mb-4" />
          <p className="text-muted mb-2">暂无上传记录</p>
          <p className="text-xs text-muted-soft mb-4">
            上传文档后，记录将自动保存在这里
          </p>
          <Link
            to="/upload"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-btn bg-primary text-on-primary text-sm font-medium hover:bg-primary-active transition-colors"
          >
            <ExternalLink size={14} />
            去上传文档
          </Link>
        </div>
      )}

      {/* List */}
      {!loading && !error && uploads.length > 0 && (
        <div className="space-y-3">
          {uploads.map(u => (
            <div
              key={u.id}
              className="bg-surface-card border border-hairline rounded-card p-4 flex items-center justify-between gap-4"
            >
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1.5">
                  <FileText size={16} className="text-muted-soft flex-shrink-0" />
                  <h3 className="text-sm font-medium text-ink truncate">{u.file_name}</h3>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-soft">
                  <span>{formatDate(u.uploaded_at)}</span>
                  <span>
                    <span className="text-node-device">概念 {u.device_count}</span>
                    {' · '}
                    <span className="text-node-fault">问题 {u.fault_count}</span>
                    {' · '}
                    <span className="text-node-solution">方案 {u.solution_count}</span>
                  </span>
                  <span>
                    关系: HAS_FAULT {u.has_fault_count} · SOLVED_BY {u.solved_by_count}
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2 flex-shrink-0">
                <Link
                  to="/graph"
                  className="px-3 py-1.5 rounded-btn text-xs font-medium bg-surface-soft text-muted hover:text-ink transition-colors"
                >
                  查看图谱
                </Link>
                <button
                  onClick={() => handleDelete(u.id)}
                  disabled={deleting === u.id}
                  className="p-1.5 rounded-btn text-muted-soft hover:text-error transition-colors disabled:opacity-50"
                >
                  {deleting === u.id ? (
                    <Loader2 size={16} className="animate-spin" />
                  ) : (
                    <Trash2 size={16} />
                  )}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
