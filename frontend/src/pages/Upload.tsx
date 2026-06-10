import { useState, useRef } from 'react';
import { Upload, Download, Copy, ArrowRight, Check, Loader2 } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { parse, type ParseResponse } from '../api';

type ParseState = 'idle' | 'parsing' | 'done' | 'error';

export default function UploadPage() {
  const [dragOver, setDragOver] = useState(false);
  const [state, setState] = useState<ParseState>('idle');
  const [fileName, setFileName] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [result, setResult] = useState<ParseResponse['data'] | null>(null);
  const [copied, setCopied] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleFile = async (file: File) => {
    const supported = ['pdf', 'docx', 'pptx', 'xlsx', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'tiff', 'txt'];
    const ext = file.name.split('.').pop()?.toLowerCase() || '';
    if (!supported.includes(ext)) {
      alert(`不支持的文件格式: .${ext}`);
      return;
    }
    setFileName(file.name);
    setState('parsing');
    setErrorMsg('');
    try {
      const res = await parse(file);
      setResult(res.data);
      setState('done');
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : '解析失败');
      setState('error');
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  const handleCopy = () => {
    if (!result?.markdown_text) return;
    navigator.clipboard.writeText(result.markdown_text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto">
      <h2 className="text-[28px] font-display text-ink mb-2">文档解析</h2>
      <p className="text-muted mb-8">上传 PDF / DOCX / PPTX / XLSX / 图片，自动转换为 Markdown</p>

      {/* Drop zone */}
      {state === 'idle' && (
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
          <Upload size={40} className="mx-auto text-muted-soft mb-4" />
          <p className="text-lg font-medium text-ink mb-1">拖拽文件到此处或点击上传</p>
          <p className="text-sm text-muted">支持 PDF / DOCX / PPTX / XLSX / 图片 / TXT，单文件最大 50MB</p>
        </div>
      )}

      {/* Parsing */}
      {state === 'parsing' && (
        <div className="text-center py-16">
          <Loader2 size={40} className="mx-auto text-primary animate-spin mb-4" />
          <p className="text-lg font-medium text-ink">正在解析 {fileName}...</p>
          <p className="text-sm text-muted mt-1">调用 MinerU，约 5—60 秒</p>
          <div className="mt-6 w-64 mx-auto h-1 bg-surface-card rounded-full overflow-hidden">
            <div className="h-full bg-primary animate-pulse-ring rounded-full" style={{ width: '60%' }} />
          </div>
        </div>
      )}

      {/* Done */}
      {state === 'done' && result && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-canvas border border-hairline rounded-card p-5">
            <h3 className="text-sm font-semibold text-ink mb-3 uppercase tracking-wider">Markdown 预览</h3>
            <div className="markdown-body">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{result.markdown_text}</ReactMarkdown>
            </div>
          </div>
          <div className="space-y-4">
            <div className="bg-canvas border border-hairline rounded-card p-5">
              <h3 className="text-sm font-semibold text-ink mb-3 uppercase tracking-wider">文档信息</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span className="text-muted">文件名</span><span className="text-ink font-medium">{result.file_name}</span></div>
                <div className="flex justify-between"><span className="text-muted">页数</span><span className="text-ink">{result.page_count}</span></div>
                <div className="flex justify-between"><span className="text-muted">解析耗时</span><span className="text-ink">{(result.parse_time_ms / 1000).toFixed(2)}s</span></div>
                <div className="flex justify-between"><span className="text-muted">引擎</span><span className="text-ink">hybrid-auto</span></div>
              </div>
            </div>
            <div className="space-y-2">
              <button onClick={handleCopy} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-btn border border-hairline text-sm font-medium hover:bg-surface-card transition-colors">
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? '已复制' : '复制 Markdown'}
              </button>
              <button onClick={() => {
                const blob = new Blob([result.markdown_text], { type: 'text/markdown' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = result.file_name.replace(/\.[^.]+$/, '') + '.md';
                a.click();
                URL.revokeObjectURL(url);
              }} className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-btn border border-hairline text-sm font-medium hover:bg-surface-card transition-colors">
                <Download size={16} />
                下载 MD 文件
              </button>
              <a href="/extract" className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-btn bg-primary text-on-primary text-sm font-medium hover:bg-primary-active transition-colors">
                <ArrowRight size={16} />
                去抽取实体关系
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Error */}
      {state === 'error' && (
        <div className="text-center py-16">
          <div className="w-16 h-16 mx-auto bg-surface-card rounded-full flex items-center justify-center mb-4">
            <span className="text-error text-2xl">!</span>
          </div>
          <p className="text-lg font-medium text-ink">解析失败</p>
          <p className="text-sm text-muted mt-1">{errorMsg}</p>
          <button onClick={() => setState('idle')} className="mt-4 px-5 py-2 rounded-btn bg-primary text-on-primary text-sm font-medium hover:bg-primary-active transition-colors">
            重新上传
          </button>
        </div>
      )}
    </div>
  );
}
