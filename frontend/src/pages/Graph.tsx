import { useState, useEffect, useRef, useCallback } from 'react';
import { Search, X, ZoomIn, ZoomOut, Maximize2, ChevronRight, Loader2 } from 'lucide-react';
import { graphAll, graphStats, graphSearch, graphNode } from '../api';

interface GraphNode { id: string; name: string; type: string; x?: number; y?: number; vx?: number; vy?: number; degree?: number }
interface GraphEdge { from: string; to: string; type: string }
interface Stats { nodes: { device: number; fault: number; solution: number }; relations: { has_fault: number; solved_by: number } }
interface Neighbor { name: string; type: string; relation: string; direction: string }

const TYPE_COLORS: Record<string, string> = {
  Device: '#3B82F6',
  Fault: '#F97316',
  Solution: '#10B981',
};
const TYPE_LABELS: Record<string, string> = {
  Device: '概念',
  Fault: '问题',
  Solution: '方案',
};

function runSimulation(
  nodes_: GraphNode[], edges_: GraphEdge[],
  width: number, height: number,
  ticks: number,
): GraphNode[] {
  const nodes: GraphNode[] = nodes_.map(n => ({
    ...n, x: n.x ?? width / 2 + (Math.random() - 0.5) * 200,
    y: n.y ?? height / 2 + (Math.random() - 0.5) * 200,
    vx: 0, vy: 0,
  }));
  const nodeMap = new Map(nodes.map(n => [n.id, n]));

  nodes.forEach(n => { n.degree = 0; });
  edges_.forEach(e => {
    const a = nodeMap.get(e.from); if (a) a.degree = (a.degree || 0) + 1;
    const b = nodeMap.get(e.to); if (b) b.degree = (b.degree || 0) + 1;
  });

  const cx = width / 2, cy = height / 2;

  for (let t = 0; t < ticks; t++) {
    const cool = 1 - t / ticks;
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        const dx = nodes[i].x! - nodes[j].x!;
        const dy = nodes[i].y! - nodes[j].y!;
        const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
        const force = 600 * cool / (dist * dist);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        nodes[i].vx! += fx; nodes[i].vy! += fy;
        nodes[j].vx! -= fx; nodes[j].vy! -= fy;
      }
    }
    for (const e of edges_) {
      const a = nodeMap.get(e.from), b = nodeMap.get(e.to);
      if (!a || !b) continue;
      const dx = b.x! - a.x!;
      const dy = b.y! - a.y!;
      const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const force = (dist - 85) * 0.006 * cool;
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      a.vx! += fx; a.vy! += fy;
      b.vx! -= fx; b.vy! -= fy;
    }
    for (const n of nodes) {
      n.vx! += (cx - n.x!) * 0.003;
      n.vy! += (cy - n.y!) * 0.003;
      n.vx! *= 0.8; n.vy! *= 0.8;
      const speed = Math.sqrt(n.vx! ** 2 + n.vy! ** 2);
      if (speed > 4) { n.vx! = (n.vx! / speed) * 4; n.vy! = (n.vy! / speed) * 4; }
      n.x! += n.vx!;
      n.y! += n.vy!;
    }
  }
  nodes.forEach(n => { n.vx = (Math.random() - 0.5) * 0.2; n.vy = (Math.random() - 0.5) * 0.2; });
  return nodes;
}

function gentlePhysics(nodes: GraphNode[], edges: GraphEdge[], cx: number, cy: number) {
  const nodeMap = new Map(nodes.map(n => [n.id, n]));
  // Very weak repulsion
  for (let i = 0; i < nodes.length; i++) {
    for (let j = i + 1; j < nodes.length; j++) {
      const dx = nodes[i].x! - nodes[j].x!;
      const dy = nodes[i].y! - nodes[j].y!;
      const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
      const force = 0.15 / (dist * dist);
      const fx = (dx / dist) * force;
      const fy = (dy / dist) * force;
      nodes[i].vx! += fx; nodes[i].vy! += fy;
      nodes[j].vx! -= fx; nodes[j].vy! -= fy;
    }
  }
  // Very soft edge springs
  for (const e of edges) {
    const a = nodeMap.get(e.from), b = nodeMap.get(e.to);
    if (!a || !b) continue;
    const dx = b.x! - a.x!;
    const dy = b.y! - a.y!;
    const dist = Math.max(1, Math.sqrt(dx * dx + dy * dy));
    const force = (dist - 85) * 0.0003;
    const fx = (dx / dist) * force;
    const fy = (dy / dist) * force;
    a.vx! += fx; a.vy! += fy;
    b.vx! -= fx; b.vy! -= fy;
  }
  // Center gravity + random jitter
  for (const n of nodes) {
    n.vx! += (cx - n.x!) * 0.0003;
    n.vy! += (cy - n.y!) * 0.0003;
    n.vx! += (Math.random() - 0.5) * 0.06;
    n.vy! += (Math.random() - 0.5) * 0.06;
    n.vx! *= 0.97;
    n.vy! *= 0.97;
    const speed = Math.sqrt(n.vx! ** 2 + n.vy! ** 2);
    if (speed > 0.4) { n.vx! = (n.vx! / speed) * 0.4; n.vy! = (n.vy! / speed) * 0.4; }
    n.x! += n.vx!;
    n.y! += n.vy!;
  }
}

export default function GraphPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [loaded, setLoaded] = useState(false);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Stats | null>(null);
  const nodesRef = useRef<GraphNode[]>([]);
  const edgesRef = useRef<GraphEdge[]>([]);
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<{ name: string; type: string; relations: number }[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [selectedNode, setSelectedNode] = useState<{ node: { name: string; type: string; properties: Record<string, string> }; neighbors: Neighbor[] } | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const cameraRef = useRef({ x: 0, y: 0, zoom: 1 });
  const animRef = useRef(0);
  const dragRef = useRef({ active: false, startX: 0, startY: 0, camX: 0, camY: 0 });
  const frozenRef = useRef(false);

  // Load data once
  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const all = await graphAll();
        if (cancelled) return;
        const simNodes = runSimulation(all.data.nodes, all.data.edges, 900, 600, 150);
        nodesRef.current = simNodes;
        edgesRef.current = all.data.edges;
        try {
          const st = await graphStats();
          if (!cancelled) setStats(st.data);
        } catch {
          if (!cancelled) setStats(null);
        }
        if (!cancelled) {
          setLoaded(true);
          setLoading(false);
        }
      } catch {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, []);

  // Continuous animation loop
  useEffect(() => {
    if (!loaded) return;

    const loop = () => {
      const canvas = canvasRef.current;
      const container = containerRef.current;
      if (!canvas || !container) { animRef.current = requestAnimationFrame(loop); return; }

      const rect = container.getBoundingClientRect();
      const w = rect.width, h = rect.height;
      if (w <= 0 || h <= 0) { animRef.current = requestAnimationFrame(loop); return; }

      // Gentle physics when not dragging
      if (!dragRef.current.active && !frozenRef.current) {
        gentlePhysics(nodesRef.current, edgesRef.current, 0, 0);
      }

      // Render
      canvas.width = w * devicePixelRatio;
      canvas.height = h * devicePixelRatio;
      canvas.style.width = w + 'px';
      canvas.style.height = h + 'px';
      const ctx = canvas.getContext('2d')!;
      ctx.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
      const cam = cameraRef.current;
      const nodes = nodesRef.current;
      const edges = edgesRef.current;

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.translate(w / 2 + cam.x, h / 2 + cam.y);
      ctx.scale(cam.zoom, cam.zoom);

      const nodeMap = new Map(nodes.map(n => [n.id, n]));
      ctx.strokeStyle = '#e6dfd8';
      ctx.lineWidth = 0.8 / cam.zoom;
      for (const e of edges) {
        const a = nodeMap.get(e.from), b = nodeMap.get(e.to);
        if (!a || !b) continue;
        ctx.beginPath();
        ctx.moveTo(a.x!, a.y!);
        ctx.lineTo(b.x!, b.y!);
        ctx.stroke();
      }

      for (const n of nodes) {
        const r = Math.min(18, 4 + (n.degree || 0) * 2.5);
        ctx.beginPath();
        ctx.arc(n.x!, n.y!, r, 0, Math.PI * 2);
        ctx.fillStyle = TYPE_COLORS[n.type] || '#999';
        ctx.globalAlpha = 0.88;
        ctx.fill();
        ctx.globalAlpha = 1;
        if (r > 6 && cam.zoom > 0.5) {
          ctx.fillStyle = '#141413';
          ctx.font = `${Math.max(9, r * 0.7)}px Inter, sans-serif`;
          ctx.textAlign = 'center';
          const label = n.name.length > 10 ? n.name.slice(0, 10) + '…' : n.name;
          ctx.fillText(label, n.x!, n.y! + r + 12);
        }
      }

      ctx.restore();
      animRef.current = requestAnimationFrame(loop);
    };

    animRef.current = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animRef.current);
  }, [loaded]);

  // Pan handlers
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    dragRef.current = { active: true, startX: e.clientX, startY: e.clientY, camX: cameraRef.current.x, camY: cameraRef.current.y };
  }, []);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
      frozenRef.current = true;
    }
    cameraRef.current.x = dragRef.current.camX + dx;
    cameraRef.current.y = dragRef.current.camY + dy;
  }, []);

  const handleMouseUp = useCallback(() => {
    dragRef.current.active = false;
    setTimeout(() => { frozenRef.current = false; }, 300);
  }, []);

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const delta = e.deltaY > 0 ? 0.9 : 1.1;
    cameraRef.current.zoom = Math.max(0.15, Math.min(3, cameraRef.current.zoom * delta));
  }, []);

  const handleCanvasClick = useCallback((e: React.MouseEvent) => {
    if (dragRef.current.active) { dragRef.current.active = false; return; }
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const rect = container.getBoundingClientRect();
    const cam = cameraRef.current;
    const mx = (e.clientX - rect.left - rect.width / 2 - cam.x) / cam.zoom;
    const my = (e.clientY - rect.top - rect.height / 2 - cam.y) / cam.zoom;

    for (const n of nodesRef.current) {
      const r = Math.min(18, 4 + (n.degree || 0) * 2.5);
      const dx = n.x! - mx, dy = n.y! - my;
      if (dx * dx + dy * dy < (r + 6) * (r + 6)) {
        setSelectedNode(null);
        setDetailLoading(true);
        graphNode(n.name).then(res => {
          setSelectedNode(res.data);
          setDetailLoading(false);
        }).catch(() => setDetailLoading(false));
        return;
      }
    }
    setSelectedNode(null);
  }, []);

  const handleSearch = async () => {
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    setSearchResults(null);
    try { const res = await graphSearch(q); setSearchResults(res.data.nodes); } catch { setSearchResults([]); }
    setSearching(false);
  };

  const zoomIn = () => { cameraRef.current.zoom = Math.min(3, cameraRef.current.zoom * 1.2); };
  const zoomOut = () => { cameraRef.current.zoom = Math.max(0.15, cameraRef.current.zoom * 0.8); };
  const resetView = () => { cameraRef.current = { x: 0, y: 0, zoom: 1 }; };

  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto">
      <h2 className="text-[28px] font-display text-ink mb-2">知识图谱</h2>
      <p className="text-muted mb-8">力导向图 — 展示所有概念、问题与方案之间的关联</p>

      {/* Toolbar */}
      <div className="flex flex-col sm:flex-row gap-4 mb-4">
        <div className="flex-1 flex gap-2">
          <div className="flex-1 relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-soft" />
            <input type="text"
              className="w-full bg-canvas border border-hairline rounded-btn pl-9 pr-4 py-2.5 text-sm text-body placeholder:text-muted-soft focus:outline-none focus:border-primary"
              placeholder="搜索并高亮节点…"
              value={query} onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') handleSearch(); }}
            />
            {query && (
              <button onClick={() => { setQuery(''); setSearchResults(null); }} className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-soft hover:text-muted">
                <X size={14} />
              </button>
            )}
          </div>
          <button onClick={handleSearch} disabled={!query.trim() || searching}
            className={`px-4 py-2.5 rounded-btn text-sm font-medium transition-colors ${
              query.trim() ? 'bg-primary text-on-primary hover:bg-primary-active' : 'bg-surface-card text-muted-soft cursor-not-allowed'
            }`}>
            {searching ? <Loader2 size={16} className="animate-spin" /> : '搜索'}
          </button>
        </div>
        {stats && (
          <div className="flex gap-3 flex-shrink-0">
            {[
              { label: '概念', count: stats.nodes.device, color: 'bg-node-device' },
              { label: '问题', count: stats.nodes.fault, color: 'bg-node-fault' },
              { label: '方案', count: stats.nodes.solution, color: 'bg-node-solution' },
            ].map(nt => (
              <div key={nt.label} className="flex items-center gap-2 text-xs text-muted">
                <span className={`w-3 h-3 rounded-full ${nt.color}`} />
                {nt.label} <span className="text-muted-soft">{nt.count}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid lg:grid-cols-4 gap-4">
        {/* Canvas */}
        <div
          className="lg:col-span-3 bg-canvas border border-hairline rounded-card overflow-hidden relative select-none"
          style={{ height: '550px' }}
          ref={containerRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onWheel={handleWheel}
          onClick={handleCanvasClick}
        >
          {loading && (
            <div className="absolute inset-0 flex items-center justify-center bg-canvas/80 z-10">
              <div className="text-center">
                <Loader2 size={32} className="animate-spin text-primary mx-auto mb-3" />
                <p className="text-sm text-muted">加载图谱数据…</p>
              </div>
            </div>
          )}
          <canvas ref={canvasRef} className="cursor-grab active:cursor-grabbing" />
          {/* Zoom controls */}
          <div className="absolute top-3 right-3 flex gap-1 z-10">
            <button onClick={zoomIn} className="p-2 rounded-btn bg-canvas border border-hairline text-muted hover:text-ink transition-colors"><ZoomIn size={16} /></button>
            <button onClick={zoomOut} className="p-2 rounded-btn bg-canvas border border-hairline text-muted hover:text-ink transition-colors"><ZoomOut size={16} /></button>
            <button onClick={resetView} className="p-2 rounded-btn bg-canvas border border-hairline text-muted hover:text-ink transition-colors"><Maximize2 size={16} /></button>
          </div>
          {/* Legend */}
          <div className="absolute bottom-3 left-3 flex gap-4 z-10 bg-canvas/90 rounded-btn px-3 py-1.5 border border-hairline">
            {Object.entries(TYPE_LABELS).map(([type, label]) => (
              <div key={type} className="flex items-center gap-1.5 text-xs text-muted">
                <span className="w-2.5 h-2.5 rounded-full" style={{ background: TYPE_COLORS[type] }} />
                {label}
              </div>
            ))}
          </div>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {searchResults && !selectedNode && (
            <div className="bg-canvas border border-hairline rounded-card p-4">
              <h3 className="text-sm font-semibold text-ink mb-3">搜索结果 ({searchResults.length})</h3>
              <div className="space-y-1 max-h-[480px] overflow-y-auto">
                {searchResults.map(r => (
                  <button key={r.name}
                    onClick={() => {
                      setSelectedNode(null); setDetailLoading(true);
                      graphNode(r.name).then(res => { setSelectedNode(res.data); setDetailLoading(false); }).catch(() => setDetailLoading(false));
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-btn text-sm hover:bg-surface-soft transition-colors text-body">
                    <div className="flex items-center gap-2">
                      <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: TYPE_COLORS[r.type] || '#999' }} />
                      <span className="truncate text-left">{r.name}</span>
                    </div>
                    <span className="text-xs text-muted-soft">{r.relations}</span>
                  </button>
                ))}
                {searchResults.length === 0 && (
                  <p className="text-xs text-muted-soft text-center py-4">未找到匹配节点</p>
                )}
              </div>
            </div>
          )}

          {selectedNode && (
            <div className="bg-canvas border border-hairline rounded-card p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-ink">节点详情</h3>
                <button onClick={() => setSelectedNode(null)} className="text-muted-soft hover:text-muted"><X size={16} /></button>
              </div>
              <div className="space-y-3 text-sm">
                <div>
                  <p className="text-xs text-muted-soft mb-1">名称</p>
                  <p className="text-ink font-medium">{selectedNode.node.name}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-soft mb-1">类型</p>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium" style={{ background: TYPE_COLORS[selectedNode.node.type] + '18', color: TYPE_COLORS[selectedNode.node.type] }}>
                    <span className="w-2 h-2 rounded-full" style={{ background: TYPE_COLORS[selectedNode.node.type] }} />
                    {TYPE_LABELS[selectedNode.node.type] || selectedNode.node.type}
                  </span>
                </div>
                {Object.keys(selectedNode.node.properties).length > 0 && (
                  <div>
                    <p className="text-xs text-muted-soft mb-1">属性</p>
                    {Object.entries(selectedNode.node.properties).map(([k, v]) => (
                      <p key={k} className="text-xs text-body leading-relaxed">{k}: {v}</p>
                    ))}
                  </div>
                )}
                <div>
                  <p className="text-xs text-muted-soft mb-1">关联节点 ({selectedNode.neighbors.length})</p>
                  <div className="space-y-1 max-h-[280px] overflow-y-auto">
                    {selectedNode.neighbors.slice(0, 15).map(n => (
                      <button key={n.name + n.relation}
                        onClick={() => {
                          setSelectedNode(null); setDetailLoading(true);
                          graphNode(n.name).then(res => { setSelectedNode(res.data); setDetailLoading(false); }).catch(() => setDetailLoading(false));
                        }}
                        className="w-full flex items-center gap-2 px-2 py-1.5 rounded-btn text-xs hover:bg-surface-soft transition-colors">
                        <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: TYPE_COLORS[n.type] || '#999' }} />
                        <span className="text-body truncate">{n.name}</span>
                        <span className="text-muted-soft ml-auto flex items-center gap-0.5 flex-shrink-0">
                          {n.relation} <ChevronRight size={12} />
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {detailLoading && (
            <div className="bg-canvas border border-hairline rounded-card p-5">
              <div className="flex items-center gap-2 text-sm text-muted-soft">
                <Loader2 size={16} className="animate-spin" /> 加载中…
              </div>
            </div>
          )}

          {!searchResults && !selectedNode && !detailLoading && (
            <div className="bg-canvas border border-hairline rounded-card p-5">
              <h3 className="text-sm font-semibold text-ink mb-3">操作说明</h3>
              <div className="text-xs text-muted-soft space-y-2">
                <p>拖拽鼠标平移视图</p>
                <p>滚轮缩放</p>
                <p>点击节点查看详情</p>
              </div>
              {stats && (
                <div className="mt-4 pt-4 border-t border-hairline-soft">
                  <p className="text-xs text-muted-soft">
                    {stats.nodes.device + stats.nodes.fault + stats.nodes.solution} 个节点 · {stats.relations.has_fault + stats.relations.solved_by} 条关系
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
