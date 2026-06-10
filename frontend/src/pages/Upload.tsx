import { useState, useRef } from 'react';
import { Upload as UploadIcon, Database, Loader2, Check, ArrowRight, RotateCcw } from 'lucide-react';
import { parse, extract, ingest } from '../api';

type Phase = 'idle' | 'uploading' | 'parsing' | 'extracting' | 'ingesting' | 'done' | 'error';

const phaseLabels: Record<Phase, string> = {
  idle: '',
  uploading: '',
  parsing: 'MinerU 文档解析',
  extracting: 'LangExtract 实体抽取',
  ingesting: 'Neo4j 图谱入库',
  done: '',
  error: '',
};

export default function UploadPage() {
  const [dragOver, setDragOver] = useState(false);
  const [phase, setPhase] = useState<Phase>('idle');
  const [fileName, setFileName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<{ entities: number; relations: number; nodes: number; rels: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    const supported = ['pdf', 'docx', 'pptx', 'xlsx', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'tiff', 'txt'];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!supported.includes(ext)) {
      alert(`不支持的文件格式: .${ext}`);
      return;
    }
    setFileName(file.name);
    setErrorMsg('');
    setResult(null);

    try {
      // 阶段1：解析
      setPhase('parsing');
      const parseRes = await parse(file);

      // 阶段2：抽取
      setPhase('extracting');
      const extractRes = await extract(parseRes.data.markdown_text);

      // 阶段3：写库
      setPhase('ingesting');
      const ingestRes = await ingest(extractRes.data.extractions);

      setResult({
        entities: extractRes.data.stats.entity_count.Device + extractRes.data.stats.entity_count.Fault + extractRes.data.stats.entity_count.Solution,
        relations: extractRes.data.stats.relation_count.has_fault + extractRes.data.stats.relation_count.solved_by,
        nodes: ingestRes.data.nodes_created.total,
        rels: ingestRes.data.relations_created.total,
      });
      setPhase('done');
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : '处理失败');
      setPhase('error');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const reset = () => {
    setPhase('idle');
    setFileName('');
    setErrorMsg('');
    setResult(null);
  };

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto">
      <h2 className="text-[28px] font-display text-ink mb-2">文档入库</h2>
      <p className="text-muted mb-8">上传文档，自动完成解析、抽取、入库全流程</p>

      {/* Idle: Upload zone */}
      {(phase === 'idle' || phase === 'error') && (
        <div
          className={`relative border-2 border-dashed rounded-card p-16 text-center transition-all cursor-pointer ${
            dragOver ? 'border-primary bg-surface-soft' : 'border-hairline hover:border-muted-soft'
          }`}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => fileRef.current?.click()}
        >
          <input ref={fileRef} type="file" className="hidden" onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) handleFile(file);
          }} accept=".pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.webp,.bmp,.tiff,.txt" />
          <UploadIcon size={40} className="mx-auto text-muted-soft mb-4" />
          <p className="text-lg font-medium text-ink mb-1">拖拽文件到此处或点击上传</p>
          <p className="text-sm text-muted">支持 PDF / DOCX / PPTX / XLSX / 图片 / TXT，单文件最大 50MB</p>
          <p className="text-xs text-muted-soft mt-2">上传后自动解析 → 抽取 → 入库</p>

          {phase === 'error' && (
            <div className="mt-6 p-4 bg-surface-card border border-hairline rounded-card inline-block mx-auto">
              <p className="text-sm text-error">{errorMsg}</p>
              <button onClick={(e) => { e.stopPropagation(); reset(); }} className="mt-2 text-xs text-primary hover:underline">重新上传</button>
            </div>
          )}
        </div>
      )}

      {/* Processing: 3-phase progress */}
      {(phase === 'parsing' || phase === 'extracting' || phase === 'ingesting') && (
        <div className="max-w-xl mx-auto bg-canvas border border-hairline rounded-card p-8">
          <div className="flex items-center gap-3 mb-6">
            <Loader2 size={24} className="text-primary animate-spin flex-shrink-0" />
            <div>
              <p className="text-lg font-medium text-ink">{fileName}</p>
              <p className="text-sm text-muted">{phaseLabels[phase]}...</p>
            </div>
          </div>

          <div className="space-y-0">
            {(['parsing', 'extracting', 'ingesting'] as Phase[]).map((p, i) => {
              const idx = (['parsing', 'extracting', 'ingesting'] as Phase[]).indexOf(phase);
              let status: 'done' | 'active' | 'wait' = 'wait';
              if (i < idx) status = 'done';
              else if (i === idx) status = 'active';
              return (
                <div key={p} className="relative">
                  {i < 2 && <div className={`absolute left-[15px] top-8 w-0.5 h-8 -translate-x-1/2 ${status === 'done' ? 'bg-success' : 'bg-hairline'}`} />}
                  <div className="flex items-center gap-4 pb-4">
                    <div className={`w-[30px] h-[30px] rounded-full flex items-center justify-center flex-shrink-0 ${
                      status === 'done' ? 'bg-success text-white' :
                      status === 'active' ? 'bg-primary text-white' :
                      'bg-surface-card text-muted-soft'
                    }`}>
                      {status === 'done' ? <Check size={14} /> :
                       status === 'active' ? <Loader2 size={14} className="animate-spin" /> :
                       <span className="text-xs">{i + 1}</span>}
                    </div>
                    <span className={`text-sm ${status === 'wait' ? 'text-muted-soft' : status === 'active' ? 'text-ink font-medium' : 'text-body'}`}>
                      {phaseLabels[p]}
                    </span>
                    {status === 'done' && <Check size={14} className="text-success ml-auto" />}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Done: result card */}
      {phase === 'done' && result && (
        <div className="max-w-2xl mx-auto">
          <div className="bg-canvas border border-hairline rounded-card p-8 text-center">
            <div className="w-16 h-16 mx-auto bg-success/10 rounded-full flex items-center justify-center mb-4">
              <Check size={32} className="text-success" />
            </div>
            <h3 className="text-xl font-semibold text-ink mb-2">入库完成</h3>
            <p className="text-muted mb-6">{fileName}</p>

            <div className="grid grid-cols-2 gap-4 mb-8">
              <div className="bg-surface-card rounded-card px-4 py-3">
                <p className="text-2xl font-semibold text-ink">{result.entities}</p>
                <p className="text-xs text-muted">实体</p>
              </div>
              <div className="bg-surface-card rounded-card px-4 py-3">
                <p className="text-2xl font-semibold text-ink">{result.relations}</p>
                <p className="text-xs text-muted">关系</p>
              </div>
            </div>
            <p className="text-sm text-muted-soft mb-8">
              {result.nodes} 个节点 · {result.rels} 条关系已写入 Neo4j
            </p>

            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <a href="/graph" className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn border border-hairline text-sm font-medium hover:bg-surface-card transition-colors">
                <Database size={16} />
                查看图谱
                <ArrowRight size={14} />
              </a>
              <a href="/query" className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-btn bg-primary text-on-primary text-sm font-medium hover:bg-primary-active transition-colors">
                <ArrowRight size={16} />
                去问答
              </a>
            </div>

            <button onClick={reset} className="mt-6 inline-flex items-center gap-1 text-xs text-muted hover:text-ink transition-colors">
              <RotateCcw size={12} />
              上传更多文档
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
