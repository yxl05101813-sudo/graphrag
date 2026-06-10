import { useState, useRef } from 'react';
import { Upload, Zap, FileText, Search, Database, MessageSquare, Check, Loader2, ChevronDown, ChevronRight, ArrowRight, RotateCcw } from 'lucide-react';
import { pipeline, type PipelineResponse } from '../api';

type Stage = 'idle' | 'uploading' | 'running' | 'done' | 'error';

interface PhaseResult {
  key: string;
  icon: React.FC<{ size?: number }>;
  label: string;
  status: 'wait' | 'ok' | 'error' | 'skipped';
  time?: string;
  detail?: string;
}

function buildPhases(data: PipelineResponse['data']): PhaseResult[] {
  const steps = data.pipeline_steps;
  return [
    {
      key: 'parse', icon: FileText, label: 'MinerU 文档解析',
      status: steps.parse?.status === 'ok' ? 'ok' : steps.parse?.status === 'error' ? 'error' : steps.parse?.status === 'skipped' ? 'skipped' : 'wait',
      time: steps.parse?.time_ms != null ? `${(steps.parse.time_ms / 1000).toFixed(2)}s` : undefined,
      detail: steps.parse?.output_preview ? `输出预览:\n${steps.parse.output_preview}` : steps.parse?.error,
    },
    {
      key: 'extract', icon: Search, label: 'LangExtract 实体抽取',
      status: steps.extract?.status === 'ok' ? 'ok' : steps.extract?.status === 'error' ? 'error' : steps.extract?.status === 'skipped' ? 'skipped' : 'wait',
      time: steps.extract?.time_ms != null ? `${(steps.extract.time_ms / 1000).toFixed(2)}s` : undefined,
      detail: steps.extract?.entity_count != null ? `实体: ${steps.extract.entity_count} 个\n关系: ${steps.extract.relation_count} 条` : steps.extract?.error,
    },
    {
      key: 'ingest', icon: Database, label: 'Neo4j 图谱入库',
      status: steps.ingest?.status === 'ok' ? 'ok' : steps.ingest?.status === 'error' ? 'error' : steps.ingest?.status === 'skipped' ? 'skipped' : 'wait',
      time: steps.ingest?.time_ms != null ? `${(steps.ingest.time_ms / 1000).toFixed(2)}s` : undefined,
      detail: steps.ingest?.nodes_created != null ? `写入节点: ${steps.ingest.nodes_created} 个\n写入关系: ${steps.ingest.relations_created} 条` : steps.ingest?.error,
    },
    {
      key: 'query', icon: MessageSquare, label: 'Agent 智能问答',
      status: steps.query?.status === 'ok' ? 'ok' : steps.query?.status === 'error' ? 'error' : steps.query?.status === 'skipped' ? 'skipped' : 'wait',
      time: steps.query?.time_ms != null ? `${(steps.query.time_ms / 1000).toFixed(2)}s` : undefined,
      detail: steps.query?.tool_calls ? steps.query.tool_calls.map((tc: { tool: string; args: Record<string, unknown> }) => `→ ${tc.tool}(${JSON.stringify(tc.args)})`).join('\n') : steps.query?.error,
    },
  ];
}

export default function PipelinePage() {
  const [stage, setStage] = useState<Stage>('idle');
  const [dragOver, setDragOver] = useState(false);
  const [fileName, setFileName] = useState('');
  const [question, setQuestion] = useState('');
  const [phases, setPhases] = useState<PhaseResult[]>([]);
  const [answer, setAnswer] = useState('');
  const [totalTime, setTotalTime] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [expandedTools, setExpandedTools] = useState<Record<string, boolean>>({});
  const fileRef = useRef<HTMLInputElement>(null);
  const fileDataRef = useRef<File | null>(null);

  const handleFile = (file: File) => {
    const supported = ['pdf', 'docx', 'pptx', 'xlsx', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'tiff', 'txt'];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!supported.includes(ext)) {
      alert(`不支持的文件格式: .${ext}`);
      return;
    }
    setFileName(file.name);
    fileDataRef.current = file;
  };

  const runPipeline = async () => {
    if (!fileDataRef.current || !question.trim()) return;
    setStage('running');
    setErrorMsg('');
    setAnswer('');
    setPhases([]);

    try {
      const res = await pipeline(fileDataRef.current, question);
      const data = res.data;
      setPhases(buildPhases(data));
      setAnswer(data.answer);
      setTotalTime(data.total_time_ms);
      setStage('done');
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : '流水线执行失败');
      setStage('error');
    }
  };

  const reset = () => {
    setStage('idle');
    setFileName('');
    setQuestion('');
    setPhases([]);
    setAnswer('');
    setErrorMsg('');
    fileDataRef.current = null;
  };

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto">
      <h2 className="text-[28px] font-display text-ink mb-2">一键流水线</h2>
      <p className="text-muted mb-8">上传文档 + 输入问题，自动完成解析→抽取→入库→问答全流程</p>

      {(stage === 'idle' || stage === 'error') && (
        <>
          <div className="grid lg:grid-cols-2 gap-8">
            <div className="bg-canvas border border-hairline rounded-card p-8">
              <div className="flex items-center gap-2 mb-4">
                <span className="w-6 h-6 rounded-full bg-primary text-on-primary text-xs font-bold flex items-center justify-center">1</span>
                <h3 className="text-lg font-semibold text-ink">上传文档</h3>
              </div>
              <div
                className={`border-2 border-dashed rounded-card p-10 text-center transition-all cursor-pointer ${
                  dragOver ? 'border-primary bg-surface-soft' : 'border-hairline hover:border-muted-soft'
                } ${fileName ? 'border-success bg-surface-soft' : ''}`}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={(e) => { e.preventDefault(); setDragOver(false); const f = e.dataTransfer.files[0]; if (f) handleFile(f); }}
                onClick={() => fileRef.current?.click()}
              >
                <input ref={fileRef} type="file" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} accept=".pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.webp,.bmp,.tiff,.txt" />
                {fileName ? (
                  <div>
                    <FileText size={32} className="mx-auto text-success mb-2" />
                    <p className="text-ink font-medium">{fileName}</p>
                    <p className="text-xs text-muted-soft mt-1">点击更换文件</p>
                  </div>
                ) : (
                  <div>
                    <Upload size={32} className="mx-auto text-muted-soft mb-2" />
                    <p className="text-muted">拖拽文件到此处或点击上传</p>
                    <p className="text-xs text-muted-soft mt-1">PDF / DOCX / PPTX / XLSX / TXT / 图片</p>
                  </div>
                )}
              </div>
            </div>

            <div className="bg-canvas border border-hairline rounded-card p-8 flex flex-col">
              <div className="flex items-center gap-2 mb-4">
                <span className="w-6 h-6 rounded-full bg-surface-card text-ink text-xs font-bold flex items-center justify-center">2</span>
                <h3 className="text-lg font-semibold text-ink">输入问题</h3>
              </div>
              <p className="text-sm text-muted mb-3">你想从这份文档中了解什么？</p>
              <textarea
                className="flex-1 w-full min-h-[140px] bg-canvas border border-hairline rounded-btn p-3 text-sm text-body placeholder:text-muted-soft resize-none focus:outline-none focus:border-primary"
                placeholder="例如：服务器X有什么故障？"
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
              />
            </div>
          </div>

          {stage === 'error' && (
            <div className="mt-4 p-4 bg-surface-card border border-hairline rounded-card">
              <p className="text-sm text-error">{errorMsg}</p>
            </div>
          )}

          <div className="mt-8 text-center">
            <button
              onClick={runPipeline}
              disabled={!fileName || !question.trim()}
              className={`inline-flex items-center gap-2 px-8 py-3 rounded-btn text-sm font-medium transition-colors ${
                fileName && question.trim() ? 'bg-primary text-on-primary hover:bg-primary-active' : 'bg-surface-card text-muted-soft cursor-not-allowed'
              }`}
            >
              <Zap size={18} />
              开始执行流水线
            </button>
          </div>
        </>
      )}

      {stage === 'running' && (
        <div className="text-center py-16">
          <Loader2 size={48} className="mx-auto text-primary animate-spin mb-4" />
          <p className="text-lg font-medium text-ink">流水线执行中...</p>
          <p className="text-sm text-muted mt-1">MinerU → LangExtract → Neo4j → Agent</p>
          <div className="mt-6 w-64 mx-auto h-1 bg-surface-card rounded-full overflow-hidden">
            <div className="h-full bg-primary animate-pulse-ring rounded-full" style={{ width: '60%' }} />
          </div>
        </div>
      )}

      {stage === 'done' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-canvas border border-hairline rounded-card p-6">
              <h3 className="text-sm font-semibold text-ink mb-4 uppercase tracking-wider">
                执行进度 <span className="text-muted-soft font-normal normal-case text-xs ml-2">总耗时 {(totalTime / 1000).toFixed(2)}s</span>
              </h3>
              <div className="space-y-3">
                {phases.map(phase => (
                  <div key={phase.key} className="flex items-start gap-3">
                    <span className="mt-0.5">
                      {phase.status === 'ok' ? <Check size={16} className="text-success" /> :
                       phase.status === 'error' ? <span className="text-error font-bold text-sm">!</span> :
                       phase.status === 'skipped' ? <span className="text-muted-soft text-xs">—</span> :
                       <Loader2 size={16} className="text-muted-soft animate-spin" />}
                    </span>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className={`text-sm ${phase.status === 'skipped' ? 'text-muted-soft' : 'text-body'}`}>{phase.label}</p>
                        {phase.time && <span className={`text-xs ${phase.status === 'ok' ? 'text-success' : 'text-error'}`}>{phase.time}</span>}
                      </div>
                      {phase.detail && phase.status !== 'wait' && (
                        <button onClick={() => setExpandedTools(prev => ({ ...prev, [phase.key]: !prev[phase.key] }))} className="flex items-center gap-1 text-xs text-primary hover:underline mt-1">
                          {expandedTools[phase.key] ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          查看详情
                        </button>
                      )}
                      {expandedTools[phase.key] && phase.detail && (
                        <pre className="mt-2 p-3 bg-surface-dark text-on-dark-soft text-xs rounded-btn overflow-x-auto font-mono whitespace-pre-wrap">{phase.detail}</pre>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {answer && (
              <div className="bg-canvas border border-hairline rounded-card p-6">
                <h3 className="text-sm font-semibold text-ink mb-4 uppercase tracking-wider">回答</h3>
                <div className="text-sm text-body whitespace-pre-wrap leading-relaxed">{answer}</div>
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="bg-canvas border border-hairline rounded-card p-5">
              <h3 className="text-sm font-semibold text-ink mb-3 uppercase tracking-wider">操作</h3>
              <div className="space-y-2">
                <button className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-btn border border-hairline text-sm font-medium hover:bg-surface-card transition-colors">
                  <FileText size={16} />
                  导出完整报告
                </button>
                <button onClick={reset} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-btn border border-hairline text-sm font-medium hover:bg-surface-card transition-colors">
                  <RotateCcw size={16} />
                  重新执行
                </button>
                <a href="/query" className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-btn bg-primary text-on-primary text-sm font-medium hover:bg-primary-active transition-colors">
                  <ArrowRight size={16} />
                  继续提问
                </a>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
