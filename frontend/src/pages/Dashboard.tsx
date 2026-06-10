import { useEffect, useState } from 'react';
import { FileText, Search, Share2, MessageSquare, Zap, Clock } from 'lucide-react';
import { health } from '../api';

type HealthStatus = 'loading' | 'ok' | 'error';

export default function Dashboard() {
  const [checks, setChecks] = useState<{ label: string; ok: boolean }[]>([]);
  const [uptime, setUptime] = useState('...');
  const [healthStatus, setHealthStatus] = useState<HealthStatus>('loading');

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
  }, []);

  const quickActions = [
    { icon: FileText, label: '上传文档', to: '/upload', color: 'bg-surface-card hover:bg-surface-cream-strong' },
    { icon: MessageSquare, label: '开始问答', to: '/query', color: 'bg-surface-card hover:bg-surface-cream-strong' },
    { icon: Zap, label: '一键流水线', to: '/pipeline', color: 'bg-primary hover:bg-primary-active text-on-primary' },
  ];

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto">
      <h2 className="text-[28px] font-display text-ink mb-2">仪表盘</h2>
      <p className="text-muted mb-8">系统运行状态与知识库概览</p>

      {/* Stats — 标记未开放 */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          { icon: FileText, label: '文档数', value: '—', delta: '（未开放）', color: 'text-node-device' },
          { icon: Search, label: '实体数', value: '—', delta: '（未开放）', color: 'text-node-fault' },
          { icon: Share2, label: '关系数', value: '—', delta: '（未开放）', color: 'text-node-solution' },
          { icon: MessageSquare, label: '问答次数', value: '—', delta: '（未开放）', color: 'text-primary' },
        ].map(s => (
          <div key={s.label} className="bg-canvas border border-hairline rounded-card p-5">
            <s.icon size={20} className={s.color} />
            <p className="text-2xl font-semibold text-ink mt-2">{s.value}</p>
            <p className="text-sm text-muted">{s.label}</p>
            <p className="text-xs text-muted-soft mt-0.5">{s.delta}</p>
          </div>
        ))}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        {/* Recent Docs — 标记未开放 */}
        <div className="lg:col-span-2 bg-canvas border border-hairline rounded-card p-5">
          <h3 className="text-lg font-semibold text-ink mb-4">最近文档上传</h3>
          <div className="text-center py-8">
            <p className="text-muted-soft text-sm">（未开放）</p>
            <p className="text-xs text-muted-soft mt-1">历史记录 API 开发中</p>
          </div>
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

      {/* Quick Actions */}
      <div className="mt-8 grid grid-cols-3 gap-4">
        {quickActions.map(action => (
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
