import { useState, useRef } from 'react';
import { Upload as UploadIcon, Database, Loader2, Check, ArrowRight, RotateCcw, X, Files } from 'lucide-react';
import { useUpload } from '../context/UploadContext';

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

const supportedExts = ['pdf', 'docx', 'pptx', 'xlsx', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'tiff', 'txt'];

function filterFiles(files: FileList | File[]): { valid: File[]; rejected: string[] } {
  const valid: File[] = [];
  const rejected: string[] = [];
  for (const f of files) {
    const ext = f.name.split('.').pop()?.toLowerCase() || '';
    if (supportedExts.includes(ext)) {
      valid.push(f);
    } else {
      rejected.push(f.name);
    }
  }
  return { valid, rejected };
}

export default function UploadPage() {
  const { phase, fileName, errorMsg, result, batchMode, batchFiles, batchIndex, batchResults, startUpload, startBatch, reset } = useUpload();
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFiles = (files: FileList | File[]) => {
    const { valid, rejected } = filterFiles(files);
    if (rejected.length > 0) {
      alert(`不支持的文件格式: ${rejected.join(', ')}`);
    }
    if (valid.length === 0) return;

    if (valid.length === 1) {
      startUpload(valid[0]);
    } else {
      startBatch(valid);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    if (e.dataTransfer.files.length > 0) handleFiles(e.dataTransfer.files);
  };

  const isProcessing = phase === 'parsing' || phase === 'extracting' || phase === 'ingesting';

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto">
      <h2 className="text-[28px] font-display text-ink mb-2">文档入库</h2>
      <p className="text-muted mb-8">上传一个或多个文档，自动完成解析、抽取、入库全流程</p>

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
          <input ref={fileRef} type="file" className="hidden" multiple
            onChange={(e) => { if (e.target.files && e.target.files.length > 0) handleFiles(e.target.files); }}
            accept=".pdf,.docx,.pptx,.xlsx,.png,.jpg,.jpeg,.webp,.bmp,.tiff,.txt" />
          <UploadIcon size={40} className="mx-auto text-muted-soft mb-4" />
          <p className="text-lg font-medium text-ink mb-1">拖拽文件到此处或点击上传</p>
          <p className="text-sm text-muted">支持 PDF / DOCX / PPTX / XLSX / 图片 / TXT，单文件最大 50MB</p>
          <p className="text-xs text-muted-soft mt-2">支持批量上传 — 拖拽多个文件或按住 Ctrl/Cmd 多选</p>

          {phase === 'error' && (
            <div className="mt-6 p-4 bg-surface-card border border-hairline rounded-card inline-block mx-auto">
              <p className="text-sm text-error">{errorMsg}</p>
              <button onClick={(e) => { e.stopPropagation(); reset(); }} className="mt-2 text-xs text-primary hover:underline">重新上传</button>
            </div>
          )}
        </div>
      )}

      {/* Processing: single or batch */}
      {isProcessing && (
        <div className="max-w-xl mx-auto bg-canvas border border-hairline rounded-card p-8">
          <div className="flex items-center gap-3 mb-2">
            <Loader2 size={24} className="text-primary animate-spin flex-shrink-0" />
            <div>
              <p className="text-lg font-medium text-ink">{fileName}</p>
              <p className="text-sm text-muted">{phaseLabels[phase as Phase]}...</p>
            </div>
          </div>

          {batchMode && (
            <p className="text-xs text-muted-soft mb-4 ml-9">
              批量处理: {batchIndex + 1} / {batchFiles.length}
            </p>
          )}

          <div className="space-y-0 mt-4">
            {(['parsing', 'extracting', 'ingesting'] as Phase[]).map((p, i) => {
              const currentIdx = (['parsing', 'extracting', 'ingesting'] as Phase[]).indexOf(phase as Phase);
              let status: 'done' | 'active' | 'wait' = 'wait';
              if (i < currentIdx) status = 'done';
              else if (i === currentIdx) status = 'active';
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

      {/* Done: single file result */}
      {phase === 'done' && !batchMode && result && (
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

      {/* Done: batch results */}
      {phase === 'done' && batchMode && (
        <div className="max-w-2xl mx-auto">
          <div className="bg-canvas border border-hairline rounded-card p-8">
            <div className="flex items-center gap-3 mb-6">
              <div className="w-10 h-10 bg-success/10 rounded-full flex items-center justify-center flex-shrink-0">
                <Files size={20} className="text-success" />
              </div>
              <div>
                <h3 className="text-lg font-semibold text-ink">批量入库完成</h3>
                <p className="text-sm text-muted">{batchResults.filter(r => r.success).length} / {batchResults.length} 个文件成功</p>
              </div>
            </div>

            {/* Per-file results */}
            <div className="space-y-2 mb-6 max-h-80 overflow-y-auto">
              {batchResults.map((item, i) => (
                <div key={i} className={`flex items-center justify-between px-4 py-3 rounded-btn border ${
                  item.success ? 'border-hairline bg-surface-card' : 'border-error/20 bg-error/5'
                }`}>
                  <div className="flex items-center gap-3 min-w-0">
                    {item.success
                      ? <Check size={16} className="text-success flex-shrink-0" />
                      : <X size={16} className="text-error flex-shrink-0" />}
                    <div className="min-w-0">
                      <p className="text-sm text-ink truncate">{item.fileName}</p>
                      {item.success
                        ? <p className="text-xs text-muted-soft">{item.entities} 实体 · {item.relations} 关系 · {item.nodes} 节点 · {item.rels} 关系</p>
                        : <p className="text-xs text-error">{item.error}</p>}
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Aggregate stats */}
            {(() => {
              const ok = batchResults.filter(r => r.success);
              const totalNodes = ok.reduce((s, r) => s + r.nodes, 0);
              const totalRels = ok.reduce((s, r) => s + r.rels, 0);
              const totalEntities = ok.reduce((s, r) => s + r.entities, 0);
              return (
                <div className="grid grid-cols-3 gap-3 mb-6">
                  <div className="bg-surface-card rounded-card px-4 py-3 text-center">
                    <p className="text-xl font-semibold text-ink">{ok.length}</p>
                    <p className="text-xs text-muted">文件</p>
                  </div>
                  <div className="bg-surface-card rounded-card px-4 py-3 text-center">
                    <p className="text-xl font-semibold text-ink">{totalEntities}</p>
                    <p className="text-xs text-muted">实体</p>
                  </div>
                  <div className="bg-surface-card rounded-card px-4 py-3 text-center">
                    <p className="text-xl font-semibold text-ink">{totalRels}</p>
                    <p className="text-xs text-muted">关系</p>
                  </div>
                </div>
              );
            })()}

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
