import { useState } from 'react';
import { Database, Cpu, Wrench, Check, Loader2 } from 'lucide-react';
import { health } from '../api';

type ConnState = 'idle' | 'testing' | 'ok' | 'error';

export default function SettingsPage() {
  const [neo4jState, setNeo4jState] = useState<ConnState>('idle');
  const [llmState, setLlmState] = useState<ConnState>('idle');
  const [neo4jUri] = useState('neo4j+s://abc123.databases.neo4j.io');
  const [neo4jUser] = useState('neo4j');
  const [neo4jPass] = useState('');
  const [llmModel] = useState('deepseek-chat');
  const [llmBaseUrl] = useState('https://api.deepseek.com');
  const [llmApiKey] = useState('');

  const testConnection = async () => {
    setNeo4jState('testing');
    setLlmState('testing');
    try {
      const res = await health();
      setNeo4jState(res.data.checks.neo4j === 'connected' ? 'ok' : 'error');
      setLlmState(res.data.checks.llm === 'available' ? 'ok' : 'error');
    } catch {
      setNeo4jState('error');
      setLlmState('error');
    }
  };

  const testing = neo4jState === 'testing' || llmState === 'testing';
  const inputClass = 'w-full bg-canvas border border-hairline rounded-btn px-3 py-2.5 text-sm text-body placeholder:text-muted-soft focus:outline-none focus:border-primary';

  return (
    <div className="p-5 lg:p-8 max-w-3xl mx-auto">
      <h2 className="text-[28px] font-display text-ink mb-2">系统设置</h2>
      <p className="text-muted mb-8">配置 Neo4j、LLM API 和 MinerU 解析引擎</p>

      {/* Neo4j */}
      <div className="bg-canvas border border-hairline rounded-card p-6 mb-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-8 h-8 rounded-lg bg-surface-card flex items-center justify-center">
            <Database size={18} className="text-ink" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-ink">Neo4j 图谱数据库</h3>
            <p className="text-xs text-muted-soft mt-0.5">AuraDB 免费实例或自建实例</p>
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">连接 URI</label>
            <input type="text" className={inputClass} defaultValue={neo4jUri} readOnly />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">用户名</label>
              <input type="text" className={inputClass} defaultValue={neo4jUser} readOnly />
            </div>
            <div>
              <label className="block text-xs font-medium text-muted mb-1.5">密码</label>
              <input type="password" className={inputClass} defaultValue={neo4jPass} placeholder="••••••••" readOnly />
            </div>
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {neo4jState === 'ok' && <><Check size={16} className="text-success" /><span className="text-xs text-success font-medium">连接成功</span></>}
              {neo4jState === 'error' && <span className="text-xs text-error">连接失败</span>}
            </div>
          </div>
        </div>
      </div>

      {/* LLM API */}
      <div className="bg-canvas border border-hairline rounded-card p-6 mb-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-8 h-8 rounded-lg bg-surface-card flex items-center justify-center">
            <Cpu size={18} className="text-ink" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-ink">LLM API</h3>
            <p className="text-xs text-muted-soft mt-0.5">用于 LangExtract 抽取和 Agent 问答</p>
          </div>
        </div>
        <div className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">模型名称</label>
            <input type="text" className={inputClass} defaultValue={llmModel} readOnly />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">Base URL</label>
            <input type="text" className={inputClass} defaultValue={llmBaseUrl} readOnly />
          </div>
          <div>
            <label className="block text-xs font-medium text-muted mb-1.5">API Key</label>
            <input type="password" className={inputClass} defaultValue={llmApiKey} placeholder="sk-..." readOnly />
          </div>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {llmState === 'ok' && <><Check size={16} className="text-success" /><span className="text-xs text-success font-medium">API 可用</span></>}
              {llmState === 'error' && <span className="text-xs text-error">API 不可用</span>}
            </div>
          </div>
        </div>
      </div>

      {/* MinerU */}
      <div className="bg-canvas border border-hairline rounded-card p-6 mb-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-8 h-8 rounded-lg bg-surface-card flex items-center justify-center">
            <Wrench size={18} className="text-ink" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-ink">MinerU 解析引擎</h3>
            <p className="text-xs text-muted-soft mt-0.5">文档解析后端配置</p>
          </div>
        </div>
        <div className="space-y-4">
          <div className="flex items-center justify-between py-2">
            <span className="text-sm text-body">引擎模式</span>
            <span className="text-sm text-ink font-medium">hybrid-auto</span>
          </div>
          <div className="flex items-center justify-between py-2 border-t border-hairline-soft">
            <span className="text-sm text-body">CLI 版本</span>
            <span className="text-sm text-muted">mineru-open-api v0.5.9</span>
          </div>
          <div className="flex items-center justify-between py-2 border-t border-hairline-soft">
            <span className="text-sm text-body">状态</span>
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-success" />
              <span className="text-xs text-success font-medium">可用</span>
            </div>
          </div>
        </div>
      </div>

      {/* Test button */}
      <div className="text-center">
        <button
          onClick={testConnection}
          disabled={testing}
          className="px-6 py-2.5 rounded-btn bg-primary text-on-primary text-sm font-medium hover:bg-primary-active transition-colors disabled:opacity-50 inline-flex items-center gap-2"
        >
          {testing && <Loader2 size={14} className="animate-spin" />}
          测试所有连接
        </button>
      </div>
    </div>
  );
}
