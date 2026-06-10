import { useState, useEffect } from 'react';
import { Search, X, ZoomIn, ZoomOut, Maximize2, ChevronRight, Loader2 } from 'lucide-react';
import { graphStats, graphSearch, graphNode } from '../api';

interface Stats { nodes: { device: number; fault: number; solution: number }; relations: { has_fault: number; solved_by: number } }
interface SearchItem { name: string; type: string; relations: number }
interface Neighbor { name: string; type: string; relation: string; direction: string }

const typeColors: Record<string, string> = {
  Device: 'bg-node-device text-node-device',
  Fault: 'bg-node-fault text-node-fault',
  Solution: 'bg-node-solution text-node-solution',
};

const typeDot: Record<string, string> = {
  Device: 'bg-node-device',
  Fault: 'bg-node-fault',
  Solution: 'bg-node-solution',
};

export default function GraphPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [selectedName, setSelectedName] = useState<string | null>(null);
  const [nodeDetail, setNodeDetail] = useState<{ node: { name: string; type: string; properties: Record<string, string> }; neighbors: Neighbor[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    graphStats().then(res => setStats(res.data)).catch(() => {});
  }, []);

  const handleSearch = async () => {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setResults(null);
    try {
      const res = await graphSearch(q);
      setResults(res.data.nodes);
    } catch { setResults([]); }
    setSearching(false);
  };

  const selectNode = async (name: string) => {
    setSelectedName(name);
    setDetailLoading(true);
    try {
      const res = await graphNode(name);
      setNodeDetail(res.data);
    } catch { setNodeDetail(null); }
    setDetailLoading(false);
  };

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto">
      <h2 className="text-[28px] font-display text-ink mb-2">知识图谱</h2>
      <p className="text-muted mb-8">浏览设备、故障、解决方案节点及其关系</p>

      {/* Search */}
      <div className="flex flex-col sm:flex-row gap-4 mb-6">
        <div className="flex-1 flex gap-2">
          <div className="flex-1 relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-soft" />
            <input
              type="text"
              className="w-full bg-canvas border border-hairline rounded-btn pl-9 pr-4 py-2.5 text-sm text-body placeholder:text-muted-soft focus:outline-none focus:border-primary"
              placeholder="搜索节点名称..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSearch(); }}
            />
            {query && (
              <button onClick={() => { setQuery(''); setResults(null); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-soft hover:text-muted">
                <X size={14} />
              </button>
            )}
          </div>
          <button
            onClick={handleSearch}
            disabled={!query.trim() || searching}
            className={`px-4 py-2.5 rounded-btn text-sm font-medium transition-colors ${
              query.trim() ? 'bg-primary text-on-primary hover:bg-primary-active' : 'bg-surface-card text-muted-soft cursor-not-allowed'
            }`}
          >
            {searching ? <Loader2 size={16} className="animate-spin" /> : '搜索'}
          </button>
        </div>
        {/* Stats */}
        {stats && (
          <div className="flex gap-3 flex-shrink-0">
            {[
              { label: 'Device', count: stats.nodes.device, color: 'bg-node-device' },
              { label: 'Fault', count: stats.nodes.fault, color: 'bg-node-fault' },
              { label: 'Solution', count: stats.nodes.solution, color: 'bg-node-solution' },
            ].map(nt => (
              <div key={nt.label} className="flex items-center gap-2 text-xs text-muted">
                <span className={`w-3 h-3 rounded-full ${nt.color}`} />
                {nt.label} <span className="text-muted-soft">{nt.count}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-4 gap-6">
        {/* Graph canvas */}
        <div className="lg:col-span-3 bg-canvas border border-hairline rounded-card min-h-[500px] relative overflow-hidden">
          <div className="absolute top-3 right-3 flex gap-1 z-10">
            <button className="p-2 rounded-btn bg-canvas border border-hairline text-muted hover:text-ink transition-colors"><ZoomIn size={16} /></button>
            <button className="p-2 rounded-btn bg-canvas border border-hairline text-muted hover:text-ink transition-colors"><ZoomOut size={16} /></button>
            <button className="p-2 rounded-btn bg-canvas border border-hairline text-muted hover:text-ink transition-colors"><Maximize2 size={16} /></button>
          </div>
          <div className="w-full h-full flex items-center justify-center p-12">
            {results === null && !selectedName && (
              <div className="text-center">
                <div className="flex items-center justify-center gap-4 mb-4">
                  {Object.entries(typeDot).map(([label, dot]) => (
                    <div key={label} className="flex items-center gap-2">
                      <span className={`w-4 h-4 rounded-full ${dot}`} />
                      <span className="text-xs text-muted">{label}</span>
                    </div>
                  ))}
                </div>
                <p className="text-muted text-sm">搜索节点名称以查看图谱</p>
                {stats && (
                  <p className="text-xs text-muted-soft mt-1">
                    {stats.nodes.device + stats.nodes.fault + stats.nodes.solution} 个节点 · {stats.relations.has_fault + stats.relations.solved_by} 条关系
                  </p>
                )}
              </div>
            )}

            {results && results.length === 0 && (
              <p className="text-muted-soft text-sm">未找到匹配节点</p>
            )}

            {results && results.length > 0 && !selectedName && (
              <div className="w-full h-[400px] flex items-center justify-center">
                <svg viewBox="0 0 700 400" className="w-full h-full">
                  <defs>
                    <marker id="arrowhead" viewBox="0 0 10 7" refX="10" refY="3.5" markerWidth="8" markerHeight="6" orient="auto">
                      <polygon points="0 0, 10 3.5, 0 7" fill="#e6dfd8" />
                    </marker>
                  </defs>
                  {/* Connect center to surrounding nodes */}
                  {results.length > 1 && results.slice(1).map((_, i) => (
                    <line key={i} x1="350" y1="180" x2={200 + i * 150} y2="320" stroke="#ebe6df" strokeWidth="1.5" markerEnd="url(#arrowhead)" />
                  ))}
                  {/* Center node: first result */}
                  <g cursor="pointer" onClick={() => selectNode(results[0].name)}>
                    <circle cx="350" cy="160" r="30" fill={results[0].type === 'Device' ? '#3B82F6' : results[0].type === 'Fault' ? '#F97316' : '#10B981'} opacity="0.9" />
                    <text x="350" y="165" fill="white" fontSize="10" textAnchor="middle" fontWeight="500">{results[0].type}</text>
                  </g>
                  <text x="350" y="210" fill="#3d3d3a" fontSize="11" textAnchor="middle" fontWeight="500">
                    {results[0].name.length > 12 ? results[0].name.slice(0, 12) + '...' : results[0].name}
                  </text>
                  {/* Surrounding nodes */}
                  {results.slice(1, 4).map((r, i) => (
                    <g key={i}>
                      <g cursor="pointer" onClick={() => selectNode(r.name)}>
                        <circle cx={200 + i * 150} cy="360" r="24" fill={r.type === 'Device' ? '#3B82F6' : r.type === 'Fault' ? '#F97316' : '#10B981'} opacity="0.85" />
                        <text x={200 + i * 150} y="364" fill="white" fontSize="9" textAnchor="middle" fontWeight="500">{r.type}</text>
                      </g>
                      <text x={200 + i * 150} y="400" fill="#3d3d3a" fontSize="10" textAnchor="middle" fontWeight="500">
                        {r.name.length > 10 ? r.name.slice(0, 10) + '...' : r.name}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            )}

            {selectedName && nodeDetail && (
              <div className="w-full h-[400px] flex items-center justify-center">
                <svg viewBox="0 0 600 360" className="w-full h-full">
                  <defs>
                    <marker id="arrowhead2" viewBox="0 0 10 7" refX="10" refY="3.5" markerWidth="8" markerHeight="6" orient="auto">
                      <polygon points="0 0, 10 3.5, 0 7" fill="#e6dfd8" />
                    </marker>
                  </defs>
                  {/* Center node */}
                  <circle cx="300" cy="160" r="32" fill={nodeDetail.node.type === 'Device' ? '#3B82F6' : nodeDetail.node.type === 'Fault' ? '#F97316' : '#10B981'} opacity="0.95" />
                  <text x="300" y="164" fill="white" fontSize="12" textAnchor="middle" fontWeight="500">{nodeDetail.node.type}</text>
                  <text x="300" y="212" fill="#141413" fontSize="13" textAnchor="middle" fontWeight="600">
                    {nodeDetail.node.name.length > 16 ? nodeDetail.node.name.slice(0, 16) + '...' : nodeDetail.node.name}
                  </text>
                  {/* Neighbors */}
                  {nodeDetail.neighbors.slice(0, 8).map((n, i) => {
                    const angle = (Math.PI * 2 / Math.min(nodeDetail.neighbors.length, 8)) * i - Math.PI / 2;
                    const cx = 300 + Math.cos(angle) * 180;
                    const cy = 160 + Math.sin(angle) * 120;
                    return (
                      <g key={i} cursor="pointer" onClick={() => selectNode(n.name)}>
                        <line x1="300" y1="160" x2={cx} y2={cy} stroke={n.relation === 'HAS_FAULT' ? '#F97316' : '#10B981'} strokeWidth="1.5" markerEnd="url(#arrowhead2)" opacity="0.5" />
                        <text x={(300 + cx) / 2} y={(160 + cy) / 2 - 4} fill="#8e8b82" fontSize="8" textAnchor="middle">{n.relation}</text>
                        <circle cx={cx} cy={cy} r="20" fill={n.type === 'Device' ? '#3B82F6' : n.type === 'Fault' ? '#F97316' : '#10B981'} opacity="0.8" />
                        <text x={cx} y={cy + 4} fill="white" fontSize="8" textAnchor="middle" fontWeight="500">{n.type}</text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}

            {selectedName && detailLoading && (
              <div className="flex items-center gap-2 text-sm text-muted-soft">
                <Loader2 size={20} className="animate-spin" /> 加载节点详情...
              </div>
            )}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Search results */}
          {results && !selectedName && (
            <div className="bg-canvas border border-hairline rounded-card p-4">
              <h3 className="text-sm font-semibold text-ink mb-3">搜索结果</h3>
              <div className="space-y-1">
                {results.map(r => (
                  <button
                    key={r.name}
                    onClick={() => selectNode(r.name)}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-btn text-sm hover:bg-surface-soft transition-colors text-body"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`w-2 h-2 rounded-full ${typeDot[r.type] || 'bg-muted'}`} />
                      {r.name}
                    </div>
                    <span className="text-xs text-muted-soft">{r.relations} rels</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {selectedName && nodeDetail && (
            <div className="bg-canvas border border-hairline rounded-card p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-ink uppercase tracking-wider">节点详情</h3>
                <button onClick={() => { setSelectedName(null); setNodeDetail(null); }} className="text-muted-soft hover:text-muted">
                  <X size={16} />
                </button>
              </div>
              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-xs text-muted-soft mb-1">名称</p>
                  <p className="text-ink font-medium">{nodeDetail.node.name}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-soft mb-1">类型</p>
                  <span className={`inline-block px-2 py-0.5 rounded text-xs font-medium ${typeColors[nodeDetail.node.type] || ''} bg-opacity-10`}>
                    {nodeDetail.node.type}
                  </span>
                </div>
                {Object.keys(nodeDetail.node.properties).length > 0 && (
                  <div>
                    <p className="text-xs text-muted-soft mb-1">属性</p>
                    {Object.entries(nodeDetail.node.properties).map(([k, v]) => (
                      <p key={k} className="text-xs text-body">{k}: {v}</p>
                    ))}
                  </div>
                )}
                <div>
                  <p className="text-xs text-muted-soft mb-1">关联节点 ({nodeDetail.neighbors.length})</p>
                  <div className="space-y-2 mt-1">
                    {nodeDetail.neighbors.slice(0, 10).map(n => (
                      <button
                        key={n.name + n.relation}
                        onClick={() => selectNode(n.name)}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-btn text-xs hover:bg-surface-soft transition-colors"
                      >
                        <span className={`w-2 h-2 rounded-full flex-shrink-0 ${typeDot[n.type] || 'bg-muted'}`} />
                        <span className="text-body truncate">{n.name}</span>
                        <span className="text-muted-soft ml-auto flex items-center gap-0.5 flex-shrink-0">
                          {n.relation}
                          <ChevronRight size={12} />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
