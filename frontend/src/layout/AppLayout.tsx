import { useState } from 'react';
import { Outlet, NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, FileText, Search, Share2, MessageSquare,
  Zap, Clock, Settings, Menu, X, ChevronRight
} from 'lucide-react';

const navItems = [
  { to: '/dashboard', icon: LayoutDashboard, label: '仪表盘' },
  { to: '/upload', icon: FileText, label: '文档解析' },
  { to: '/extract', icon: Search, label: '实体抽取' },
  { to: '/graph', icon: Share2, label: '知识图谱' },
  { to: '/query', icon: MessageSquare, label: '智能问答' },
  { to: '/pipeline', icon: Zap, label: '一键流水线' },
  { to: '/history', icon: Clock, label: '历史记录' },
  { to: '/settings', icon: Settings, label: '系统设置' },
];

export default function AppLayout() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  const currentPage = navItems.find(item => location.pathname.startsWith(item.to))?.label || '';

  return (
    <div className="flex h-screen overflow-hidden">
      {/* ===== Desktop Sidebar ===== */}
      <aside className="hidden lg:flex flex-col w-60 border-r border-hairline bg-canvas flex-shrink-0">
        <div className="flex items-center gap-3 px-5 py-5 border-b border-hairline">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <span className="text-on-primary font-bold text-sm">G</span>
          </div>
          <div>
            <h1 className="text-[15px] font-semibold text-ink leading-tight">Graph RAG</h1>
            <p className="text-xs text-muted-soft">知识图谱问答平台</p>
          </div>
        </div>
        <nav className="flex-1 py-3 px-3 space-y-1 overflow-y-auto">
          {navItems.map(({ to, icon: Icon, label }) => (
            <NavLink
              key={to}
              to={to}
              onClick={() => setMobileMenuOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 px-3 py-2.5 rounded-[8px] text-sm font-medium transition-colors ${
                  isActive
                    ? 'bg-surface-card text-ink'
                    : 'text-muted hover:text-ink hover:bg-surface-soft'
                }`
              }
            >
              <Icon size={18} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="p-4 border-t border-hairline">
          <div className="flex items-center gap-2 text-xs text-muted-soft">
            <div className="w-2 h-2 rounded-full bg-success" />
            v1.0 — 系统就绪
          </div>
        </div>
      </aside>

      {/* ===== Main Content ===== */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Top Nav */}
        <header className="h-16 border-b border-hairline bg-canvas flex items-center justify-between px-5 flex-shrink-0">
          <div className="flex items-center gap-3">
            <button
              className="lg:hidden p-2 -ml-2 rounded-btn text-muted hover:text-ink hover:bg-surface-card"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
            </button>
            <div className="hidden sm:flex items-center gap-2 text-sm text-muted">
              <span>首页</span>
              {currentPage && currentPage !== '仪表盘' && (
                <>
                  <ChevronRight size={14} />
                  <span className="text-ink font-medium">{currentPage}</span>
                </>
              )}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <a href="/pipeline" className="hidden sm:inline-flex items-center gap-1.5 px-4 py-2 rounded-btn bg-primary text-on-primary text-sm font-medium hover:bg-primary-active transition-colors">
              <Zap size={15} />
              一键流水线
            </a>
            <div className="w-8 h-8 rounded-full bg-surface-card flex items-center justify-center text-sm font-medium text-ink">
              U
            </div>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 overflow-y-auto">
          <div className="animate-fade-in">
            <Outlet />
          </div>
        </main>
      </div>

      {/* ===== Mobile Menu Overlay ===== */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div className="absolute inset-0 bg-ink/20" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-64 bg-canvas h-full shadow-xl animate-fade-in">
            <div className="flex items-center justify-between px-5 py-5 border-b border-hairline">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
                  <span className="text-on-primary font-bold text-sm">G</span>
                </div>
                <span className="font-semibold text-ink">Graph RAG</span>
              </div>
              <button onClick={() => setMobileMenuOpen(false)} className="text-muted">
                <X size={20} />
              </button>
            </div>
            <nav className="py-3 px-3 space-y-1">
              {navItems.map(({ to, icon: Icon, label }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center gap-3 px-3 py-2.5 rounded-[8px] text-sm font-medium transition-colors ${
                      isActive ? 'bg-surface-card text-ink' : 'text-muted hover:text-ink'
                    }`
                  }
                >
                  <Icon size={18} />
                  {label}
                </NavLink>
              ))}
            </nav>
          </div>
        </div>
      )}

      {/* ===== Mobile Bottom TabBar ===== */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 bg-canvas border-t border-hairline flex justify-around py-2 z-40">
        {[
          { to: '/dashboard', icon: LayoutDashboard, label: '首页' },
          { to: '/upload', icon: FileText, label: '解析' },
          { to: '/query', icon: MessageSquare, label: '问答' },
          { to: '/pipeline', icon: Zap, label: '流水线' },
        ].map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex flex-col items-center gap-0.5 px-3 py-1 text-[11px] font-medium transition-colors ${
                isActive ? 'text-primary' : 'text-muted-soft'
              }`
            }
          >
            <Icon size={20} />
            {label}
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
