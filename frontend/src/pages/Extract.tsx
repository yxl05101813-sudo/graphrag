import { useState } from 'react';
import { Search, Download, Copy, Check, Loader2, FileText, ArrowRight, Database } from 'lucide-react';
import { extract, ingest, type Extraction, type IngestResponse } from '../api';

type PageState = 'idle' | 'extracting' | 'ingesting' | 'done' | 'error';

interface EntityItem { class: string; text: string; color: string }
interface RelationItem { class: string; from: string; to: string }

const classColors: Record<string, string> = {
  Device: 'text-node-device',
  Fault: 'text-node-fault',
  Solution: 'text-node-solution',
};

function toDisplay(extractions: Extraction[]): { entities: EntityItem[]; relations: RelationItem[] } {
  const entities: EntityItem[] = [];
  const relations: RelationItem[] = [];
  for (const e of extractions) {
    const cls = e.extraction_class;
    if (cls === 'Device' || cls === 'Fault' || cls === 'Solution') {
      entities.push({ class: cls, text: e.extraction_text, color: classColors[cls] || 'text-muted' });
    } else {
      relations.push({
        class: cls,
        from: e.attributes?.from || '',
        to: e.attributes?.to || '',
      });
    }
  }
  return { entities, relations };
}

export default function ExtractPage() {
  const [state, setState] = useState<PageState>('idle');
  const [text, setText] = useState('');
  const [entities, setEntities] = useState<EntityItem[]>([]);
  const [relations, setRelations] = useState<RelationItem[]>([]);
  const [rawExtractions, setRawExtractions] = useState<Extraction[]>([]);
  const [ingestResult, setIngestResult] = useState<IngestResponse['data'] | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const handleExtract = async () => {
    if (!text.trim()) return;
    setState('extracting');
    setErrorMsg('');
    try {
      const res = await extract(text);
      const { entities: e, relations: r } = toDisplay(res.data.extractions);
      setEntities(e);
      setRelations(r);
      setRawExtractions(res.data.extractions);
      setIngestResult(null);
      setState('done');
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : '抽取失败');
      setState('error');
    }
  };

  const handleIngest = async () => {
    if (rawExtractions.length === 0) return;
    setState('ingesting');
    try {
      const res = await ingest(rawExtractions);
      setIngestResult(res.data);
      setState('done');
    } catch (e: unknown) {
      setErrorMsg(e instanceof Error ? e.message : '入库失败');
      setState('error');
    }
  };

  const handleCopyJSON = () => {
    navigator.clipboard.writeText(JSON.stringify(rawExtractions, null, 2));
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto">
      <h2 className="text-[28px] font-display text-ink mb-2">实体抽取</h2>
      <p className="text-muted mb-8">对文档解析输出的 Markdown 文本进行实体关系抽取</p>

      {(state === 'idle' || state === 'error') && (
        <div className="max-w-3xl">
          <div className="bg-canvas border border-hairline rounded-card p-6">
            <h3 className="text-sm font-semibold text-ink mb-3 uppercase tracking-wider">输入文本</h3>
            <textarea
              className="w-full h-48 bg-canvas border border-hairline rounded-btn p-4 text-sm text-body placeholder:text-muted-soft resize-none focus:outline-none focus:border-primary"
              placeholder="粘贴 Markdown 文本或从文档解析结果导入..."
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
            {errorMsg && (
              <p className="text-sm text-error mt-2">{errorMsg}</p>
            )}
            <div className="flex justify-between items-center mt-4">
              <p className="text-xs text-muted-soft">
                本体类型：Device | Fault | Solution &nbsp; 关系：has_fault | solved_by
              </p>
              <button
                onClick={handleExtract}
                disabled={!text.trim()}
                className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-btn text-sm font-medium transition-colors ${
                  text.trim() ? 'bg-primary text-on-primary hover:bg-primary-active' : 'bg-surface-card text-muted-soft cursor-not-allowed'
                }`}
              >
                <Search size={16} />
                开始抽取
              </button>
            </div>
          </div>
        </div>
      )}

      {state === 'extracting' && (
        <div className="text-center py-16">
          <Loader2 size={40} className="mx-auto text-primary animate-spin mb-4" />
          <p className="text-lg font-medium text-ink">正在抽取实体关系...</p>
          <p className="text-sm text-muted mt-1">调用 LangExtract · 预计 2-5 秒</p>
        </div>
      )}

      {state === 'ingesting' && (
        <div className="text-center py-16">
          <Loader2 size={40} className="mx-auto text-primary animate-spin mb-4" />
          <p className="text-lg font-medium text-ink">正在写入 Neo4j...</p>
        </div>
      )}

      {state === 'done' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 bg-canvas border border-hairline rounded-card p-5">
            <h3 className="text-sm font-semibold text-ink mb-3 uppercase tracking-wider">源文本</h3>
            <pre className="text-sm text-body whitespace-pre-wrap font-sans leading-relaxed">{text}</pre>
          </div>
          <div className="lg:col-span-2 space-y-6">
            {/* Entities */}
            <div className="bg-canvas border border-hairline rounded-card p-5">
              <h3 className="text-sm font-semibold text-ink mb-3 uppercase tracking-wider">
                实体 <span className="text-muted font-normal normal-case">({entities.length})</span>
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-hairline">
                      <th className="text-left py-2 text-muted font-medium text-xs uppercase tracking-wider">类型</th>
                      <th className="text-left py-2 text-muted font-medium text-xs uppercase tracking-wider">内容</th>
                    </tr>
                  </thead>
                  <tbody>
                    {entities.map((e, i) => (
                      <tr key={i} className="border-b border-hairline-soft last:border-0">
                        <td className="py-2.5"><span className={`text-xs font-medium ${e.color}`}>{e.class}</span></td>
                        <td className="py-2.5 text-body">{e.text}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Relations */}
            <div className="bg-canvas border border-hairline rounded-card p-5">
              <h3 className="text-sm font-semibold text-ink mb-3 uppercase tracking-wider">
                关系 <span className="text-muted font-normal normal-case">({relations.length})</span>
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-hairline">
                      <th className="text-left py-2 text-muted font-medium text-xs uppercase tracking-wider">关系类型</th>
                      <th className="text-left py-2 text-muted font-medium text-xs uppercase tracking-wider">头实体</th>
                      <th className="text-left py-2 text-muted font-medium text-xs uppercase tracking-wider">尾实体</th>
                    </tr>
                  </thead>
                  <tbody>
                    {relations.map((r, i) => (
                      <tr key={i} className="border-b border-hairline-soft last:border-0">
                        <td className="py-2.5"><span className="text-xs font-medium text-accent-amber">{r.class}</span></td>
                        <td className="py-2.5 text-body">{r.from}</td>
                        <td className="py-2.5 text-body">{r.to}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Ingest result */}
            {ingestResult && (
              <div className="bg-surface-card border border-hairline rounded-card p-5">
                <div className="flex items-center gap-2 mb-2">
                  <Database size={16} className="text-success" />
                  <span className="text-sm font-medium text-ink">已写入 Neo4j</span>
                </div>
                <p className="text-xs text-muted">
                  {ingestResult.nodes_created.total} 个节点 · {ingestResult.relations_created.total} 条关系 · {(ingestResult.ingest_time_ms / 1000).toFixed(2)}s
                </p>
              </div>
            )}

            {/* Actions */}
            <div className="flex flex-wrap gap-3">
              <button onClick={handleCopyJSON} className="flex items-center gap-2 px-4 py-2.5 rounded-btn border border-hairline text-sm font-medium hover:bg-surface-card transition-colors">
                {copied ? <Check size={16} /> : <Copy size={16} />}
                {copied ? '已复制' : '复制 JSON'}
              </button>
              <button onClick={() => {
                const blob = new Blob([JSON.stringify(rawExtractions, null, 2)], { type: 'application/json' });
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                a.href = url; a.download = 'extractions.json'; a.click();
                URL.revokeObjectURL(url);
              }} className="flex items-center gap-2 px-4 py-2.5 rounded-btn border border-hairline text-sm font-medium hover:bg-surface-card transition-colors">
                <Download size={16} />
                下载 JSON
              </button>
              <button onClick={() => { setState('idle'); setText(''); setEntities([]); setRelations([]); setRawExtractions([]); setIngestResult(null); }} className="flex items-center gap-2 px-4 py-2.5 rounded-btn border border-hairline text-sm font-medium hover:bg-surface-card transition-colors">
                <FileText size={16} />
                重新抽取
              </button>
              <button
                onClick={handleIngest}
                disabled={rawExtractions.length === 0}
                className={`flex items-center gap-2 px-5 py-2.5 rounded-btn text-sm font-medium transition-colors ${
                  rawExtractions.length > 0 ? 'bg-primary text-on-primary hover:bg-primary-active' : 'bg-surface-card text-muted-soft cursor-not-allowed'
                }`}
              >
                <Database size={16} />
                写入 Neo4j
                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
