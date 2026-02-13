import { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { 
  Send, User, Cpu, Sparkles, Loader2, Layout, 
  MessageCircle, Zap, ShieldCheck, Moon, Sun, Plus,
  Database, AlertCircle, LogOut, ChevronRight
} from 'lucide-react';

// --- 类型定义 ---
interface ChatSession {
  id: string;
  title: string;
  lastUpdate: number;
}

interface Message {
  id: string;
  sender: 'user' | 'ai';
  content: string;
}

// --- 纯前端解析器：解决 Markdown 和 换行问题 ---
const SafeMarkdown = ({ text }: { text: string }) => {
  if (typeof text !== 'string') return null;

  // 处理 **加粗** 语法，替换为紫色加粗标签
  const processBold = (input: string) => {
    const parts = input.split(/(\*\*.*?\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="text-[#75207D] dark:text-[#c060c9] font-extrabold px-0.5">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return part;
    });
  };

  return (
    <div className="message-text">
      {text.split('\n').map((line, i) => (
        <div key={i} className="min-h-[1.2em]">
          {processBold(line)}
        </div>
      ))}
    </div>
  );
};

const API_BASE = window.location.hostname === 'localhost' ? 'http://localhost:8080/api' : '/api';

const MODELS = [
  { id: 'gemini-flash', name: 'Gemini 3 Flash', icon: <Zap className="w-3 h-3" /> },
  { id: 'deepseek', name: 'DeepSeek R1', icon: <Database className="w-3 h-3" /> },
  { id: 'qwen-max', name: 'Qwen Max', icon: <Sparkles className="w-3 h-3" /> }
];

const App = () => {
  // 基础状态
  const [theme, setTheme] = useState(localStorage.getItem('suat_theme') || 'light');
  const [user, setUser] = useState(localStorage.getItem('suat_user'));
  const [view, setView] = useState(localStorage.getItem('suat_token') ? 'chat' : 'profile');
  
  // 会话状态
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSid, setCurrentSid] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  
  // 交互状态
  const [input, setInput] = useState('');
  const [model, setModel] = useState('gemini-flash');
  const [isStreaming, setIsStreaming] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // 认证状态
  const [isLoginMode, setIsLoginMode] = useState(true);
  const [authForm, setAuthForm] = useState({ username: '', password: '' });
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // 初始化：获取历史会话
  useEffect(() => {
    if (user && view === 'chat') {
      loadAllSessions();
    }
    document.documentElement.className = theme;
  }, [user, view, theme]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // --- API 逻辑 ---

  const loadAllSessions = async () => {
    const token = localStorage.getItem('suat_token');
    try {
      const res = await fetch(`${API_BASE}/ai/sessions`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setSessions(data);
        if (data.length > 0 && !currentSid) switchSession(data[0].id);
      }
    } catch (e) { console.error("Session load failed", e); }
  };

  const createNewSession = async () => {
    const token = localStorage.getItem('suat_token');
    const title = `新对话 ${new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}`;
    try {
      const res = await fetch(`${API_BASE}/ai/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ title })
      });
      if (res.ok) {
        const newS = await res.json();
        setSessions(prev => [newS, ...prev]);
        setCurrentSid(newS.id);
        setMessages([]);
      }
    } catch (e) {}
  };

  const switchSession = async (sid: string) => {
    setCurrentSid(sid);
    const token = localStorage.getItem('suat_token');
    try {
      const res = await fetch(`${API_BASE}/ai/history/${sid}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        const data = await res.json();
        setMessages(data.map((m: any) => ({
          id: m.id,
          sender: m.sender.toLowerCase() === 'user' ? 'user' : 'ai',
          content: m.content
        })));
      }
    } catch (e) {}
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    
    // 注册校验：必须是特定前缀
    if (!isLoginMode) {
      const prefix = authForm.username.substring(0, 4).toUpperCase();
      const validPrefixes = ['SUAT', 'XJY', 'XMU'];
      if (!validPrefixes.some(p => authForm.username.toUpperCase().startsWith(p))) {
        setAuthError('账号必须以 SUAT、XJY 或 XMU 开头');
        return;
      }
    }

    setAuthLoading(true);
    try {
      const endpoint = isLoginMode ? '/auth/login' : '/auth/register';
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(authForm)
      });
      const data = await res.json();
      if (res.ok) {
        if (isLoginMode) {
          localStorage.setItem('suat_token', data.token);
          localStorage.setItem('suat_user', authForm.username);
          setUser(authForm.username);
          setView('chat');
        } else {
          setIsLoginMode(true);
          setAuthError('注册成功，请登录');
        }
      } else {
        setAuthError(data.message || '认证失败');
      }
    } catch (err) {
      setAuthError('无法连接到服务器');
    } finally { setAuthLoading(false); }
  };

  const sendMessage = async () => {
    if (!input.trim() || isStreaming || !currentSid) return;

    const userContent = input;
    const userMsg: Message = { id: Date.now().toString(), sender: 'user', content: userContent };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsStreaming(true);

    const aiMsgId = (Date.now() + 1).toString();
    setMessages(prev => [...prev, { id: aiMsgId, sender: 'ai', content: '' }]);

    try {
      const token = localStorage.getItem('suat_token');
      const response = await fetch(`${API_BASE}/ai/chat/stream`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ message: userContent, modelKey: model, sessionId: currentSid }),
      });

      if (!response.body) throw new Error("Stream error");
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let acc = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const chunk = decoder.decode(value);
        const lines = chunk.split('\n');
        for (const line of lines) {
          if (line.startsWith('data:')) {
            const data = line.substring(5).trim();
            if (data === '[DONE]') break;
            acc += data;
            // 关键：函数式更新防止页面变白
            setMessages(prev => prev.map(m => m.id === aiMsgId ? { ...m, content: acc } : m));
          }
        }
      }
    } catch (err: any) {
      setMessages(prev => prev.map(m => m.id === aiMsgId ? { ...m, content: `Error: ${err.message}` } : m));
    } finally { setIsStreaming(false); }
  };

  // --- 界面组件 ---

  return (
    <div className={`flex h-screen overflow-hidden ${theme === 'dark' ? 'bg-[#0a0514] text-white' : 'bg-[#f8f9fa] text-gray-900'}`}>
      {/* 侧边栏：会话管理 */}
      <aside className={`flex flex-col bg-white dark:bg-black/40 border-r border-gray-200 dark:border-white/5 transition-all duration-300 ${isSidebarOpen ? 'w-72' : 'w-0 opacity-0'}`}>
        <div className="p-6 shrink-0">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-10 h-10 bg-[#75207D] rounded-xl flex items-center justify-center shadow-lg"><Cpu className="text-white w-6 h-6" /></div>
            <span className="font-black text-xl text-[#75207D] dark:text-white tracking-tighter uppercase">SUAT-GPT</span>
          </div>
          <button onClick={createNewSession} className="w-full flex items-center justify-center gap-2 py-3 bg-[#75207D] text-white rounded-2xl font-bold text-sm hover:opacity-90 transition-all">
            <Plus size={18}/> <span>开启新会话</span>
          </button>
        </div>
        
        <div className="flex-1 overflow-y-auto px-4 space-y-2 custom-scrollbar">
          {sessions.map(s => (
            <button 
              key={s.id} 
              onClick={() => switchSession(s.id)}
              className={`w-full text-left p-4 rounded-2xl truncate text-xs font-bold transition-all flex items-center gap-3 ${currentSid === s.id ? 'bg-[#75207D]/10 text-[#75207D]' : 'text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5'}`}
            >
              <MessageCircle size={14} /> {s.title}
            </button>
          ))}
        </div>

        <div className="p-4 border-t dark:border-white/5 space-y-2">
          <button onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} className="w-full flex items-center gap-3 p-3 rounded-xl text-xs font-bold text-gray-400 hover:bg-gray-100 dark:hover:bg-white/5 transition-all">
            {theme === 'light' ? <Moon size={16}/> : <Sun size={16}/>} <span>切换主题</span>
          </button>
          <button onClick={() => { localStorage.clear(); window.location.reload(); }} className="w-full flex items-center gap-3 p-3 rounded-xl text-xs font-bold text-red-500 hover:bg-red-50 dark:hover:bg-red-500/10 transition-all">
             <LogOut size={16}/> <span>断开连接</span>
          </button>
        </div>
      </aside>

      {/* 主界面 */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-16 flex items-center justify-between px-6 border-b dark:border-white/5 bg-white/50 dark:bg-black/20 backdrop-blur-md">
          <button onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="p-2 hover:bg-gray-100 dark:hover:bg-white/5 rounded-lg">
            <Layout size={20} className="text-[#75207D]" />
          </button>
          <div className="text-[10px] font-black text-gray-400 uppercase tracking-widest">
            {user ? `Agent: ${user}` : 'System Standby'}
          </div>
        </header>

        <div className="flex-1 overflow-y-auto">
          {view === 'chat' ? (
            <div className="flex flex-col h-full">
              <div className="flex-1 p-4 lg:p-8 space-y-8 max-w-4xl mx-auto w-full">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center opacity-30 py-20">
                    <Sparkles size={64} className="text-[#75207D] mb-4" />
                    <p className="text-xl font-bold">等待指令输入...</p>
                  </div>
                ) : (
                  messages.map(msg => (
                    <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-2`}>
                      <div className={`flex gap-4 max-w-[90%] ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
                        <div className={`w-10 h-10 shrink-0 rounded-2xl flex items-center justify-center shadow-lg ${msg.sender === 'user' ? 'bg-[#75207D] text-white' : 'bg-white dark:bg-white/10 text-[#75207D]'}`}>
                          {msg.sender === 'user' ? <User size={20} /> : <Cpu size={20} />}
                        </div>
                        <div className={`px-6 py-4 rounded-[2rem] text-sm ${msg.sender === 'user' ? 'bg-[#75207D] text-white rounded-tr-none' : 'bg-white dark:bg-[#1c142e] text-gray-800 dark:text-gray-100 rounded-tl-none border dark:border-white/5 shadow-sm'}`}>
                          <SafeMarkdown text={msg.content} />
                        </div>
                      </div>
                    </div>
                  ))
                )}
                <div ref={messagesEndRef} />
              </div>

              <div className="p-6 shrink-0">
                <div className="max-w-4xl mx-auto space-y-4">
                   <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                    {MODELS.map(m => (
                      <button key={m.id} onClick={() => setModel(m.id)} className={`shrink-0 px-4 py-2 rounded-xl border text-[10px] font-black uppercase tracking-widest transition-all flex items-center gap-2 ${model === m.id ? 'bg-[#75207D] text-white border-[#75207D]' : 'bg-white dark:bg-white/5 text-gray-400 border-transparent hover:border-[#75207D]/30'}`}>
                        {m.icon} {m.name}
                      </button>
                    ))}
                  </div>
                  <div className="relative bg-white dark:bg-[#1c142e] border border-gray-200 dark:border-white/10 rounded-[2.5rem] p-3 shadow-2xl flex items-center gap-2">
                    <textarea 
                      rows={1} value={input} onChange={e => setInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), sendMessage())}
                      placeholder="键入您的指令..." 
                      className="flex-1 bg-transparent border-none focus:ring-0 text-gray-900 dark:text-white px-5 py-3 text-sm font-bold resize-none"
                    />
                    <button onClick={sendMessage} className="w-12 h-12 bg-[#75207D] text-white rounded-[1.25rem] flex items-center justify-center shadow-xl active:scale-95 transition-all">
                      {isStreaming ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            /* 登录/注册界面 */
            <div className="flex items-center justify-center h-full px-4">
              <div className="max-w-md w-full p-10 bg-white dark:bg-[#1c142e] rounded-[3rem] shadow-2xl border dark:border-white/5 space-y-8 animate-in zoom-in-95">
                <div className="text-center">
                  <ShieldCheck className="w-12 h-12 text-[#75207D] mx-auto mb-4" />
                  <h2 className="text-3xl font-black uppercase tracking-tighter italic">SUAT-GPT</h2>
                  <p className="text-[10px] font-black text-gray-400 uppercase tracking-[0.2em] mt-2">身份校验中心</p>
                </div>
                <form onSubmit={handleAuth} className="space-y-4">
                  <input 
                    type="text" required placeholder="请输入学号 (SUAT/XJY/XMU)" value={authForm.username}
                    onChange={e => setAuthForm({...authForm, username: e.target.value.toUpperCase()})}
                    className="w-full bg-gray-50 dark:bg-white/5 border-none rounded-2xl px-6 py-4 text-sm font-bold placeholder:text-gray-300"
                  />
                  <input 
                    type="password" required placeholder="请输入访问密钥" value={authForm.password}
                    onChange={e => setAuthForm({...authForm, password: e.target.value})}
                    className="w-full bg-gray-50 dark:bg-white/5 border-none rounded-2xl px-6 py-4 text-sm font-bold placeholder:text-gray-300"
                  />
                  {authError && (
                    <div className="flex items-center gap-2 text-red-500 text-[10px] font-black uppercase tracking-widest bg-red-50 dark:bg-red-500/10 p-3 rounded-xl">
                      <AlertCircle size={14}/> {authError}
                    </div>
                  )}
                  <button disabled={authLoading} className="w-full py-4 bg-[#75207D] text-white font-black rounded-2xl active:scale-95 transition-all flex items-center justify-center gap-2 shadow-lg shadow-[#75207D]/30">
                    {authLoading ? <Loader2 className="animate-spin"/> : (isLoginMode ? '激活权限' : '注册身份')}
                  </button>
                </form>
                <button onClick={() => { setIsLoginMode(!isLoginMode); setAuthError(''); }} className="w-full text-center text-[10px] font-black text-gray-400 uppercase tracking-widest hover:text-[#75207D] transition-colors">
                  {isLoginMode ? '无账号？点击申请注册' : '已有身份？点击返回登录'}
                </button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

const root = createRoot(document.getElementById('root')!);
root.render(<App />);