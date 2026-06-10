import { Filter } from 'lucide-react';

export default function HistoryPage() {
  return (
    <div className="p-5 lg:p-8 max-w-7xl mx-auto">
      <h2 className="text-[28px] font-display text-ink mb-2">历史记录</h2>
      <p className="text-muted mb-8">查看所有文档处理任务及结果</p>

      {/* 未开放横幅 */}
      <div className="mb-6 p-4 bg-surface-card border border-hairline rounded-card flex items-center gap-3">
        <span className="px-2 py-0.5 rounded text-xs font-medium bg-warning/10 text-warning">未开放</span>
        <p className="text-sm text-muted">历史记录 API 开发中</p>
      </div>

      <div className="flex items-center gap-3 mb-6">
        <Filter size={16} className="text-muted-soft" />
        {['全部', '成功', '失败'].map(f => (
          <button key={f} className="px-3 py-1.5 rounded-btn text-xs font-medium text-muted-soft bg-surface-card cursor-not-allowed" disabled>
            {f}
          </button>
        ))}
      </div>

      <div className="bg-canvas border border-hairline rounded-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-hairline bg-surface-soft/50">
                {['任务ID', '文件名', '类型', '时间', '状态', '详情', '操作'].map(h => (
                  <th key={h} className="text-left px-5 py-3 text-xs font-medium text-muted uppercase tracking-wider">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={7} className="text-center py-16">
                  <p className="text-muted-soft text-sm">（未开放）</p>
                  <p className="text-xs text-muted-soft mt-1">历史记录功能即将上线</p>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
