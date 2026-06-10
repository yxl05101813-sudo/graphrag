import { useEffect, useState } from 'react';
import { FileText, Share2, MessageSquare, Zap, Clock, Box, Upload, ArrowRight } from 'lucide-react';
import { health, graphStats, listUploads } from '../api';

type HealthStatus = 'loading' | 'ok' | 'error';

interface Stats { documents: number; entities: number; hasFault: number; solvedBy: number; devices: number; faults: number; solutions: number }
interface UploadItem { id: string; file_name: string; uploaded_at: string; device_count: number; fault_count: number; solution_count: number; has_fault_count: number; solved_by_count: number }

export default function Dashboard() {
  const [checks, setChecks] = useState<{ label: string; ok: boolean }[]>([]);
  const [uptime, setUptime] = useState('...');
  const [healthStatus, setHealthStatus] = useState<HealthStatus>('loading');
  const [stats, setStats] = useState<Stats | null>(null);
  const [uploads, setUploads] = useState<UploadItem[]>([]);

  useEffect(() => {
    health()
      .then(res => {
        setChecks([
          { label: 'MinerU', ok: res.data.checks.mineru === 'available' },
          { label: 'LLM API', ok: res.data.checks.llm === 'available' },
          { label: 'Neo4j', ok: res.data.checks.neo4j === 'connected' },
        ]);
        setUptime(res.data.status === 'healthy' ? '正常' : '降级');
        setHealthStatus('ok');
      })
      .catch(() => setHealthStatus('error'));

    graphStats()
      .then(res => {
        const d = res.data;
        setStats({
          documents: d.documents,
          entities: d.nodes.device + d.nodes.fault + d.nodes.solution,
          hasFault: d.relations.has_fault,
          solvedBy: d.relations.solved_by,
          devices: d.nodes.device,
          faults: d.nodes.fault,
          solutions: d.nodes.solution,
        });
      })
      .catch(() => {});

    listUploads()
      .then(res => setUploads(res.data.uploads))
      .catch(() => {});
  }, []);

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString('zh-CN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto">
      <h2 className="text-[28px] font-display text-ink mb-2">仪表盘</h2>
      <p className="text-muted mb-8">系统运行状态与知识库概览</p>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { icon: FileText, label: '已入库文档', value: stats?.documents ?? '—', color: 'text-node-device' },
          { icon: Box, label: '知识实体', value: stats?.entities ?? '—', color: 'text-node-fault' },
          { icon: Share2, label: '图谱关系', value: stats ? (stats.hasFault + stats.solvedBy) : '—', color: 'text-node-solution' },
          { icon: Upload, label: '最近上传', value: uploads.length > 0 ? uploads[0].file_name : '—', color: 'text-primary', hint: true },
        ].map(s => (
          <div key={s.label} className="bg-canvas border border-hairline rounded-card p-5">
            <s.icon size={20} className={s.color} />
            {s.hint ? (
              <p className="text-sm font-medium text-ink mt-2 truncate" title={String(s.value)}>{s.value}</p>
            ) : (
              <p className="text-2xl font-semibold text-ink mt-2">{s.value}</p>
            )}
            <p className="text-sm text-muted">{s.label}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Graph Overview */}
        <div className="lg:col-span-2 bg-canvas border border-hairline rounded-card p-5">
          <h3 className="text-lg font-semibold text-ink mb-4">知识图谱概览</h3>
          {stats ? (
            <div className="space-y-4">
              <div>
                <p className="text-xs text-muted-soft mb-2">节点分布</p>
                <div className="flex gap-3">
                  {[
                    { label: '概念', value: stats.devices, color: 'bg-node-device' },
                    { label: '问题', value: stats.faults, color: 'bg-node-fault' },
                    { label: '方案', value: stats.solutions, color: 'bg-node-solution' },
                  ].map(n => (
                    <div key={n.label} className="flex-1 bg-surface-card rounded-card px-4 py-3">
                      <div className="flex items-center gap-2 mb-1">
                        <div className={`w-2.5 h-2.5 rounded-full ${n.color}`} />
                        <span className="text-xs text-muted">{n.label}</span>
                      </div>
                      <p className="text-xl font-semibold text-ink">{n.value}</p>
                    </div>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs text-muted-soft mb-2">关系分布</p>
                <div className="flex gap-3">
                  {[
                    { label: 'HAS_FAULT', value: stats.hasFault },
                    { label: 'SOLVED_BY', value: stats.solvedBy },
                  ].map(r => (
                    <div key={r.label} className="flex-1 bg-surface-card rounded-card px-4 py-3">
                      <p className="text-xs text-muted mb-1">{r.label}</p>
                      <p className="text-xl font-semibold text-ink">{r.value}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-center py-8">
              <Box size={32} className="mx-auto text-muted-soft mb-3" />
              <p className="text-sm text-muted-soft">暂无图谱数据</p>
              <p className="text-xs text-muted-soft mt-1">上传文档后将自动构建知识图谱</p>
            </div>
          )}
        </div>

        {/* System Health */}
        <div className="bg-canvas border border-hairline rounded-card p-5">
          <h3 className="text-lg font-semibold text-ink mb-4">系统状态</h3>
          {healthStatus === 'loading' && (
            <p className="text-sm text-muted-soft">检测中...</p>
          )}
          {healthStatus === 'error' && (
            <p className="text-sm text-error">无法连接后端</p>
          )}
          {healthStatus === 'ok' && checks.map(check => (
            <div key={check.label} className="flex items-center justify-between py-2.5 border-b border-hairline-soft last:border-0">
              <span className="text-sm text-body">{check.label}</span>
              <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full ${check.ok ? 'bg-success' : 'bg-error'}`} />
                <span className="text-xs text-muted-soft">{check.ok ? '可用' : '异常'}</span>
              </div>
            </div>
          ))}
          <div className="mt-4 pt-3 border-t border-hairline-soft">
            <div className="flex items-center gap-2 text-xs text-muted-soft">
              <Clock size={14} />
              状态: {uptime}
            </div>
          </div>
        </div>
      </div>

      {/* Uploaded Documents */}
      {uploads.length > 0 && (
        <div className="mt-8 bg-canvas border border-hairline rounded-card p-5">
          <h3 className="text-lg font-semibold text-ink mb-4">已入库文档</h3>
          <div className="space-y-2">
            {uploads.map(u => (
              <div key={u.id} className="flex items-center justify-between py-3 px-4 bg-surface-card rounded-btn">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText size={18} className="text-node-device flex-shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm text-ink truncate">{u.file_name}</p>
                    <p className="text-xs text-muted-soft">{formatDate(u.uploaded_at)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs text-muted flex-shrink-0 ml-4">
                  <span>{u.device_count + u.fault_count + u.solution_count} 实体</span>
                  <span>{u.has_fault_count + u.solved_by_count} 关系</span>
                  <a href="/graph" className="flex items-center gap-1 text-primary hover:text-primary-active transition-colors">
                    查看图谱 <ArrowRight size={12} />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Actions */}
      <div className="mt-8 grid grid-cols-3 gap-4">
        {[
          { icon: FileText, label: '上传文档', to: '/upload', color: 'bg-surface-card hover:bg-surface-cream-strong' },
          { icon: MessageSquare, label: '开始问答', to: '/query', color: 'bg-surface-card hover:bg-surface-cream-strong' },
          { icon: Zap, label: '一键流水线', to: '/pipeline', color: 'bg-primary hover:bg-primary-active text-on-primary' },
        ].map(action => (
          <a
            key={action.label}
            href={action.to}
            className={`flex items-center justify-center gap-2 py-4 rounded-card text-sm font-medium transition-colors ${action.color}`}
          >
            <action.icon size={18} />
            {action.label}
          </a>
        ))}
      </div>
    </div>
  );
}
