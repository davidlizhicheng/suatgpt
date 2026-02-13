
import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { 
  Send, User, LogOut, Cpu, Sparkles, Loader2, Layout, 
  MessageCircle, Zap, ShieldCheck, Moon, Sun, Plus,
  Database, AlertCircle, History, Trash2, ChevronRight
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';

/** 类型定义 */
interface ChatSession {
  id: string;
  title: string;
  createdAt: number;
}

interface Message {
  id: string;
  sender: 'user' | 'ai';
  content: string;
  timestamp: number;
  model?: string;
}

const getApiBase = () => {
  if (window.location.port !== '8080' && window.location.hostname === 'localhost') {
    return 'http://localhost:8080/api';
  }
  return '/api';
};

const API_BASE = getApiBase();

// 存储组件本身而非 JSX 元素，更安全且符合 React 规范
const MODELS = [
  { id: 'qwen-public', name: 'Qwen 通用', Icon: Sparkles },
  { id: 'deepseek', name: 'DeepSeek R1', Icon: Database },
  { id: 'gemini-flash', name: 'Gemini 3 Flash', Icon: Zap }
] as const;

const App = () => {
  const [theme, setTheme] = useState<'light' | 'dark'>((localStorage.getItem('suat_theme') as any) || 'light');
  const [user, setUser] = useState<string | null>(localStorage.getItem('suat_user'));
  const [view, setView] = useState<'chat' | 'profile'>(localStorage.getItem('suat_token') ? 'chat' : 'profile');
  
  // 会话管理状态
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  
  const [input, setInput] = useState('');
  const [model, setModel] = useState<string>('qwen-public');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [isStreaming, setIsStreaming] = useState(false);
  
  // 认证状态
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [authForm, setAuthForm] = useState({ username: '', password: '' });
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');

  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.className = theme;
    localStorage.setItem('suat_theme', theme);
  }, [theme]);

  // 登录后初始化会话列表
  useEffect(() => {
    if (user && view === 'chat') {
      fetchSessions();
    }
  }, [user, view]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const fetchSessions = async () => {
    try {
      const token = localStorage.getItem('suat_token');
      const res = await fetch(`${API_BASE}/ai/sessions`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          setSessions(data);
          if (data.length > 0 && !currentSessionId) {
            loadSession(data[0].id);
          }
        }
      }
    } catch (err) { console.error("Failed to fetch sessions", err); }
  };

  const createNewChat = async () => {
    try {
      const token = localStorage.getItem('suat_token');
      const res = await fetch(`${API_BASE}/ai/sessions`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}` 
        },
        body: JSON.stringify({ title: `新会话 ${new Date().toLocaleTimeString()}` })
      });
      if (res.ok) {
        const newSession = await res.json();
        setSessions(prev => [newSession, ...prev]);
        setCurrentSessionId(newSession.id);
        setMessages([]);
      }
    } catch (err) { console.error("Failed to create session", err); }
  };

  const loadSession = async (sessionId: string) => {
    setCurrentSessionId(sessionId);
    setMessages([]);
    try {
      const token = localStorage.getItem('suat_token');
      const res = await fetch(`${API_BASE}/ai/history/${sessionId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const history = await res.json();
        if (Array.isArray(history)) {
          setMessages(history);
        }
      }
    } catch (err) { console.error("Failed to load history", err); }
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthLoading(true);
    setAuthError('');
    
    if (!isLoginMode) {
      const reg = /^(SUAT|XJY|XMU)/i;
      if (!reg.test(authForm.username)) {
        setAuthError('账号必须以 SUAT、XJY 或 XMU 开头！');
        setAuthLoading(false);
        return;
      }
    }

    try {
      const endpoint = isLoginMode ? '/auth/login' : '/auth/register';
      const response = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(authForm)
      });
      
      const data = await response.json();
      if (response.ok) {
        if (isLoginMode) {
          localStorage.setItem('suat_token', data.token);
          localStorage.setItem('suat_user', authForm.username);
          setUser(authForm.username);
          setView('chat');
        } else {
          setIsLoginMode(true);
          setAuthError('注册成功，请登录。');
        }
      } else {
        setAuthError(data.message || '操作失败，请检查输入');
      }
    } catch (err) {
      setAuthError('连接服务器失败，请确保后端 8080 已启动。');
    } finally {
      setAuthLoading(false);
    }
  };

  const sendMessage = async () => {
    if (!input.trim() || isStreaming) return;
    if (!currentSessionId) await createNewChat();

    const userMsg: Message = { id: Date.now().toString(), sender: 'user', content: input, timestamp: Date.now() };
    setMessages(prev => [...prev, userMsg]);
    const currentInput = input;
    setInput('');
    setIsStreaming(true);

    const aiMsgId = (Date.now() + 1).toString();
    setMessages(prev => [...prev, { id: aiMsgId, sender: 'ai', content: '', timestamp: Date.now() }]);

    try {
      const token = localStorage.getItem('suat_token');
      const response = await fetch(`${API_BASE}/ai/chat/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ 
          message: currentInput, 
          modelKey: model,
          sessionId: currentSessionId 
        }),
      });

      if (!response.body) throw new Error("ReadableStream not supported");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let accumulated = '';
      
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value, { stream: true });
        const lines = chunk.split('\n');
        for (const line of lines) {
          if (line.trim().startsWith('data:')) {
            const dataContent = line.trim().substring(5).trim();
            if (dataContent === '[DONE]') break;
            accumulated += dataContent;
            setMessages(prev => prev.map(m => m.id === aiMsgId ? { ...m, content: accumulated } : m));
          }
        }
      }
    } catch (err: any) {
      setMessages(prev => prev.map(m => m.id === aiMsgId ? { ...m, content: `错误: ${err.message}` } : m));
    } finally {
      setIsStreaming(false);
    }
  };

  return (
    <div className={`flex h-screen overflow-hidden ${theme === 'dark' ? 'bg-[#0a0514] text-white' : 'bg-[#f8f9fa] text-gray-900'} font-sans`}>
      {/* 侧边栏 */}
      <aside className={`flex flex-col bg-white dark:bg-black/40 backdrop-blur-3xl border-r border-gray-200 dark:border-white/5 transition-all duration-300 ${isSidebarOpen ? 'w-72' : 'w-0 overflow-hidden opacity-0'}`}>
        <div className="p-6 shrink-0">
          <div className="flex items-center gap-3 mb-8">
             <div className="w-10 h-10 bg-[#75207D] rounded-xl flex items-center justify-center shadow-lg"><Cpu className="text-white w-6 h-6" /></div>
             <span className="font-black text-xl text-[#75207D] dark:text-white uppercase tracking-tighter">SUAT-GPT</span>
          </div>
          
          <button onClick={createNewChat} className="w-full flex items-center justify-center gap-2 py-3.5 bg-[#75207D] text-white rounded-2xl font-bold text-sm shadow-xl shadow-[#75207D]/20 hover:scale-[1.02] transition-all active:scale-95">
            <Plus size={18}/> <span>开启新对话</span>
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scrollbar px-4 space-y-2">
          <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest px-2 mb-2">历史记录</div>
          {sessions.map(s => (
            <button 
              key={s.id} onClick={() => loadSession(s.id)}
              className={`w-full text-left p-4 rounded-2xl group relative transition-all flex items-center gap-3 ${currentSessionId === s.id ? 'bg-[#75207D]/10 text-[#75207D] ring-1 ring-[#75207D]/20' : 'text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5'}`}
            >
              <MessageCircle size={16} className={currentSessionId === s.id ? 'text-[#75207D]' : 'text-gray-400'} />
              <span className="text-xs font-bold truncate flex-1">{s.title}</span>
              {currentSessionId === s.id && <ChevronRight size={14} />}
            </button>
          ))}
        </div>

        <div className="p-4 border-t border-gray-100 dark:border-white/5 space-y-2">
          <button onClick={() => setView('profile')} className="w-full flex items-center gap-3 p-3 rounded-xl text-xs font-bold text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5 transition-all">
            <User size={16}/> <span>{user || '身份卡中心'}</span>
          </button>
          <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} className="w-full flex items-center gap-3 p-3 rounded-xl text-xs font-bold text-gray-500 hover:bg-gray-100 dark:hover:bg-white/5 transition-all">
            {theme === 'light' ? <Moon size={16}/> : <Sun size={16}/>} <span>切换主题</span>
          </button>
        </div>
      </aside>

      {/* 主界面 */}
      <main className="flex-1 flex flex-col min-w-0 bg-transparent">
        <header className="h-16 flex items-center px-6 border-b border-gray-200 dark:border-white/5">
          <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-lg mr-4">
            <Layout size={20} className="text-[#75207D]" />
          </button>
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest">终端在线</span>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto custom-scrollbar px-4 lg:px-0">
          {view === 'chat' ? (
            <div className="max-w-4xl mx-auto py-8 space-y-8">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center py-32 text-center">
                  <Sparkles className="text-[#75207D]/20 w-16 h-16 mb-6" />
                  <h2 className="text-2xl font-black tracking-tight">Agent 已连接</h2>
                  <p className="text-gray-400 text-sm mt-2">历史对话已加密同步。请发送指令。</p>
                </div>
              ) : (
                messages.map(msg => (
                  <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-2`}>
                    <div className={`flex items-start gap-4 max-w-[90%] ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
                      <div className={`w-9 h-9 shrink-0 rounded-xl flex items-center justify-center shadow-lg ${msg.sender === 'user' ? 'bg-[#75207D] text-white' : 'bg-white dark:bg-white/10 text-[#75207D] border dark:border-white/10'}`}>
                        {msg.sender === 'user' ? <User size={18} /> : <Cpu size={18} />}
                      </div>
                      <div className={`px-6 py-4 rounded-3xl text-sm leading-relaxed ${msg.sender === 'user' ? 'bg-[#75207D] !text-white rounded-tr-none shadow-xl shadow-[#75207D]/10' : 'bg-white dark:bg-white/5 text-gray-800 dark:text-gray-100 rounded-tl-none border border-gray-100 dark:border-white/5 shadow-sm'}`}>
                        <div className="prose prose-sm dark:prose-invert font-bold">
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>
                            {msg.content}
                          </ReactMarkdown>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
              <div ref={messagesEndRef} />
            </div>
          ) : (
            /* 登录/注册界面 */
            <div className="flex items-center justify-center h-full">
              {!user ? (
                <div className="max-w-md w-full p-10 bg-white dark:bg-[#1c142e] rounded-[3rem] shadow-2xl border border-gray-100 dark:border-white/5 space-y-8">
                  <div className="text-center">
                    <ShieldCheck className="w-12 h-12 text-[#75207D] mx-auto mb-4" />
                    <h2 className="text-3xl font-black uppercase tracking-tighter">SUAT-GPT</h2>
                    <p className="text-[10px] font-black text-gray-400 mt-2 tracking-[0.2em] uppercase">学术智能身份验证</p>
                  </div>
                  <form onSubmit={handleAuth} className="space-y-4">
                    <div className="space-y-1">
                      <input 
                        type="text" required placeholder="账号 (需 SUAT/XJY/XMU 开头)" value={authForm.username}
                        onChange={e => setAuthForm({...authForm, username: e.target.value.toUpperCase()})}
                        className="w-full bg-gray-50 dark:bg-white/5 border-gray-100 dark:border-white/10 rounded-2xl px-6 py-4 text-sm font-bold"
                      />
                    </div>
                    <input 
                      type="password" required placeholder="访问密钥" value={authForm.password}
                      onChange={e => setAuthForm({...authForm, password: e.target.value})}
                      className="w-full bg-gray-50 dark:bg-white/5 border-gray-100 dark:border-white/10 rounded-2xl px-6 py-4 text-sm font-bold"
                    />
                    {authError && <div className="p-4 bg-red-50 text-red-500 rounded-xl text-[10px] font-black flex items-center gap-2"><AlertCircle size={14}/> {authError}</div>}
                    <button disabled={authLoading} className="w-full py-4 bg-[#75207D] text-white font-black rounded-2xl shadow-xl shadow-[#75207D]/30 active:scale-95 transition-all">
                      {authLoading ? <Loader2 className="animate-spin mx-auto"/> : (isLoginMode ? '激活代理身份' : '创建特工档案')}
                    </button>
                  </form>
                  <button onClick={() => setIsLoginMode(!isLoginMode)} className="w-full text-center text-[10px] font-black text-gray-400 uppercase tracking-widest hover:text-[#75207D]">
                    {isLoginMode ? '没有档案？点击申请' : '已有档案？点击验证'}
                  </button>
                </div>
              ) : (
                <div className="max-w-md w-full p-10 bg-white dark:bg-white/5 rounded-[3rem] text-center space-y-6">
                  <div className="w-24 h-24 bg-[#75207D] text-white text-4xl font-black flex items-center justify-center rounded-[2.5rem] mx-auto shadow-2xl">{user.charAt(0)}</div>
                  <h3 className="text-2xl font-black">{user}</h3>
                  <div className="py-1 px-3 bg-green-500/10 text-green-500 inline-block rounded-full text-[10px] font-black uppercase tracking-widest border border-green-500/20">Status: Verified Agent</div>
                  <button onClick={() => {
                    localStorage.removeItem('suat_token');
                    localStorage.removeItem('suat_user');
                    setUser(null);
                    setView('profile');
                  }} className="w-full py-4 border-2 border-red-500/20 text-red-500 font-black rounded-2xl hover:bg-red-500 hover:text-white transition-all">注销连接</button>
                </div>
              )}
            </div>
          )}
        </div>

        {view === 'chat' && (
          <div className="p-4 lg:p-8 shrink-0">
            <div className="max-w-4xl mx-auto flex flex-col gap-4">
               <div className="flex gap-2">
                {MODELS.map(m => (
                  <button key={m.id} onClick={() => setModel(m.id)} className={`px-4 py-2 rounded-xl border text-[10px] font-black uppercase tracking-wider transition-all flex items-center gap-2 ${model === m.id ? 'bg-[#75207D] text-white border-[#75207D]' : 'bg-white dark:bg-white/5 text-gray-400 hover:border-[#75207D]'}`}>
                    <m.Icon className="w-3 h-3" /> {m.name}
                  </button>
                ))}
              </div>
              <div className="relative bg-white dark:bg-[#1c142e] border border-gray-200 dark:border-white/10 rounded-[2.5rem] p-3 shadow-2xl flex items-center gap-3">
                <textarea 
                  rows={1} value={input} onChange={e => setInput(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), sendMessage())}
                  placeholder="下达学术或代码指令..." 
                  className="flex-1 bg-transparent border-none focus:ring-0 text-gray-900 dark:text-white px-5 py-3 text-sm font-bold resize-none"
                />
                <button onClick={sendMessage} className="w-12 h-12 bg-[#75207D] text-white rounded-[1.25rem] flex items-center justify-center shadow-xl shadow-[#75207D]/30 active:scale-90 transition-all">
                  {isStreaming ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

const rootElement = document.getElementById('root');
if (rootElement) {
  const root = createRoot(rootElement);
  root.render(<App />);
}
