import { useState, useRef, useEffect } from 'react';
import { Send, Bot, User, Wrench, ChevronDown, ChevronRight, Loader2 } from 'lucide-react';
import { query, type ToolCall } from '../api';

interface Message {
  role: 'user' | 'assistant';
  content: string;
  toolCalls?: (ToolCall & { expanded: boolean })[];
  error?: boolean;
}

const suggestions = [
  '服务器X有什么故障？',
  '路由器Y怎么解决？',
  '最近有哪些设备出现过温度异常？',
];

export default function QueryPage() {
  const [messages, setMessages] = useState<Message[]>([
    { role: 'assistant', content: '你好！我是 Graph RAG 智能问答助手。你可以问我任何关于已入库文档的问题，我会通过知识图谱为你查找准确答案。' },
  ]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleSend = async () => {
    const q = input.trim();
    if (!q || loading) return;
    setInput('');
    setLoading(true);
    setMessages(prev => [...prev, { role: 'user', content: q }]);

    try {
      const res = await query(q);
      const tc = res.data.tool_calls.map(c => ({ ...c, expanded: false }));
      setMessages(prev => [...prev, { role: 'assistant', content: res.data.answer, toolCalls: tc.length > 0 ? tc : undefined }]);
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : '查询失败';
      setMessages(prev => [...prev, { role: 'assistant', content: msg, error: true }]);
    }
    setLoading(false);
  };

  const toggleTool = (msgIdx: number, toolIdx: number) => {
    setMessages(prev => prev.map((m, i) => {
      if (i !== msgIdx || !m.toolCalls) return m;
      return {
        ...m,
        toolCalls: m.toolCalls.map((tc, j) => j === toolIdx ? { ...tc, expanded: !tc.expanded } : tc),
      };
    }));
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex-shrink-0 px-5 lg:px-8 py-5 border-b border-hairline bg-canvas">
        <h2 className="text-[28px] font-display text-ink mb-1">智能问答</h2>
        <p className="text-sm text-muted">基于知识图谱的 Agent 问答系统</p>
      </div>

      <div className="flex-1 overflow-y-auto px-5 lg:px-8 py-6">
        <div className="max-w-3xl mx-auto space-y-6">
          {messages.map((msg, mi) => (
            <div key={mi} className={`flex gap-4 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${
                msg.role === 'assistant' ? 'bg-primary text-on-primary' : 'bg-surface-card text-ink'
              }`}>
                {msg.role === 'assistant' ? <Bot size={16} /> : <User size={16} />}
              </div>
              <div className={`flex-1 min-w-0 ${msg.role === 'user' ? 'flex flex-col items-end' : ''}`}>
                <div className={`text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-surface-card text-body px-4 py-2.5 rounded-[16px_16px_4px_16px] max-w-[80%]'
                    : msg.error ? 'text-error' : 'text-body'
                }`}>
                  {msg.content}
                </div>

                {msg.toolCalls && msg.toolCalls.length > 0 && (
                  <div className="mt-3 space-y-2">
                    {msg.toolCalls.map((tc, ti) => (
                      <div key={ti} className="border border-hairline rounded-btn overflow-hidden bg-canvas">
                        <button
                          onClick={() => toggleTool(mi, ti)}
                          className="w-full flex items-center gap-2 px-3 py-2 text-xs hover:bg-surface-soft transition-colors"
                        >
                          <Wrench size={14} className="text-primary" />
                          <span className="font-medium text-ink">{tc.tool}</span>
                          <span className="text-muted-soft ml-auto flex items-center gap-1">
                            {tc.expanded ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          </span>
                        </button>
                        {tc.expanded && (
                          <div className="px-3 pb-3 space-y-2 text-xs">
                            <div>
                              <p className="text-muted-soft mb-1">参数</p>
                              <pre className="bg-surface-dark text-on-dark-soft p-2 rounded text-xs overflow-x-auto font-mono">{JSON.stringify(tc.args, null, 2)}</pre>
                            </div>
                            <div>
                              <p className="text-muted-soft mb-1">返回</p>
                              <pre className="bg-surface-dark text-on-dark-soft p-2 rounded text-xs overflow-x-auto font-mono whitespace-pre-wrap">{tc.result}</pre>
                            </div>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex gap-4">
              <div className="w-8 h-8 rounded-full bg-primary text-on-primary flex items-center justify-center flex-shrink-0">
                <Bot size={16} />
              </div>
              <div className="flex items-center gap-2 text-sm text-muted-soft">
                <Loader2 size={16} className="animate-spin" />
                Agent 思考中...
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>
      </div>

      {messages.length <= 1 && (
        <div className="flex-shrink-0 px-5 lg:px-8 pb-3">
          <div className="max-w-3xl mx-auto flex flex-wrap gap-2">
            {suggestions.map(s => (
              <button
                key={s}
                onClick={() => setInput(s)}
                className="px-3 py-1.5 rounded-btn border border-hairline text-xs text-muted hover:text-ink hover:bg-surface-card transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex-shrink-0 px-5 lg:px-8 py-4 border-t border-hairline bg-canvas">
        <div className="max-w-3xl mx-auto flex gap-3">
          <input
            type="text"
            className="flex-1 bg-canvas border border-hairline rounded-btn px-4 py-2.5 text-sm text-body placeholder:text-muted-soft focus:outline-none focus:border-primary"
            placeholder="输入你的问题..."
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') handleSend(); }}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || loading}
            className={`px-4 py-2.5 rounded-btn flex items-center gap-2 text-sm font-medium transition-colors ${
              input.trim() && !loading ? 'bg-primary text-on-primary hover:bg-primary-active' : 'bg-surface-card text-muted-soft cursor-not-allowed'
            }`}
          >
            <Send size={16} />
            发送
          </button>
        </div>
      </div>
    </div>
  );
}
