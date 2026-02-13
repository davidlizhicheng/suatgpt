
import React, { useState, useEffect, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { GoogleGenAI } from "@google/genai";
import { 
  Send, User, LogOut, Settings, Plus, MessageSquare, Cpu, 
  Download, Sparkles, Loader2, BookOpen, Layout, X, Bell, 
  GraduationCap, Sun, Moon, Calendar, ChevronRight, FileText, 
  CheckCircle2, Database, ArrowLeft, Book, PenTool, MessageCircle, 
  Clock, PieChart, Zap, ChevronDown
} from 'lucide-react';

/** 
 * TYPES
 */
interface Message {
  id: string;
  sender: 'user' | 'ai';
  content: string;
  timestamp: number;
  model?: string;
  isDiary?: boolean;
}

interface Course {
  id: string;
  title: string;
  code: string;
  instructor: string;
  progress: number;
  time: string;
}

type ModelType = 'qwen-internal' | 'qwen-public' | 'deepseek' | 'deepseek-public' | 'gemini-flash';
type ViewType = 'chat' | 'learning' | 'notifications' | 'profile';
type ThemeType = 'light' | 'dark';

/**
 * CONFIG
 */
const API_BASE = '/api';
const MODELS = [
  { id: 'qwen-internal', name: 'Qwen 内网版', icon: <Cpu className="w-3 h-3" /> },
  { id: 'qwen-public', name: 'Qwen 通用版', icon: <Sparkles className="w-3 h-3" /> },
  { id: 'deepseek', name: 'DeepSeek R1', icon: <Database className="w-3 h-3" /> },
  { id: 'deepseek-public', name: 'DeepSeek 公网', icon: <Zap className="w-3 h-3 text-blue-400" /> },
  { id: 'gemini-flash', name: 'Gemini 3 Flash', icon: <Zap className="w-3 h-3" /> }
] as const;

/**
 * UTILS
 */
const apiFetch = async (endpoint: string, options: RequestInit = {}) => {
  const token = localStorage.getItem('suat_token');
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
    ...options.headers,
  };

  try {
    const response = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
    if (response.status === 401 && token) {
      localStorage.removeItem('suat_token');
      localStorage.removeItem('suat_user');
      window.location.reload();
    }
    return response;
  } catch (err) {
    console.error('API Fetch Error:', err);
    throw err;
  }
};

/**
 * COMPONENTS: SETTINGS MODAL
 */
const SettingsModal = ({ isOpen, onClose, theme, setTheme }: { isOpen: boolean, onClose: () => void, theme: ThemeType, setTheme: (t: ThemeType) => void }) => {
  if (!isOpen) return null;
  return (
    <div className="fixed inset-0 z-[2000] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative w-full max-w-md bg-white dark:bg-[#1c142e] border border-gray-200 dark:border-white/10 rounded-[2.5rem] p-8 shadow-2xl overflow-hidden">
        <button onClick={onClose} className="absolute top-6 right-6 text-gray-400 hover:text-suat-purple transition-colors">
          <X className="w-6 h-6" />
        </button>
        <h3 className="text-2xl font-black mb-6 flex items-center gap-2 text-gray-900 dark:text-white">
          <Settings className="w-6 h-6 text-[#75207D]" /> 系统设置
        </h3>
        <div className="space-y-6">
          <div className="flex items-center justify-between p-5 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-white/5">
            <div className="flex items-center gap-3 text-gray-700 dark:text-gray-200">
              {theme === 'light' ? <Sun className="w-5 h-5 text-orange-500" /> : <Moon className="w-5 h-5 text-indigo-400" />}
              <span className="font-bold">外观模式</span>
            </div>
            <button 
              onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
              className="bg-[#75207D] text-white px-5 py-2.5 rounded-xl text-xs font-bold shadow-lg shadow-[#75207D]/20 active:scale-95 transition-all"
            >
              切换为 {theme === 'light' ? '深色' : '浅色'}
            </button>
          </div>
          <div className="p-5 bg-gray-50 dark:bg-white/5 rounded-2xl border border-gray-100 dark:border-white/5">
            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block mb-3">系统状态</span>
            <div className="space-y-3">
              <div className="flex justify-between text-xs font-medium">
                <span className="text-gray-500">版本</span>
                <span className="text-gray-900 dark:text-white font-bold">v2.5.2-Alpha</span>
              </div>
              <div className="flex justify-between text-xs font-medium">
                <span className="text-gray-500">后端 API</span>
                <span className="text-green-500 font-bold">连接正常</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

/**
 * COMPONENTS: AUTH MODAL
 */
const AuthModal = ({ onClose, onAuthSuccess }: { onClose: () => void, onAuthSuccess: (token: string, user: string) => void }) => {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      const endpoint = isLogin ? '/auth/login' : '/auth/register';
      const res = await apiFetch(endpoint, { 
        method: 'POST', 
        body: JSON.stringify({ username, password }) 
      });
      const data = await res.json();
      if (res.ok) {
        if (isLogin) {
          localStorage.setItem('suat_token', data.token);
          localStorage.setItem('suat_user', username);
          onAuthSuccess(data.token, username);
          onClose();
        } else {
          setIsLogin(true);
          setError('注册成功！正在为您跳转登录...');
        }
      } else { setError(data.message || '系统认证失败，请重试'); }
    } catch (err) { setError('无法连接至后端，请确保 8080 端口运行中'); }
    finally { setLoading(false); }
  };

  return (
    <div className="fixed inset-0 z-[3000] flex items-center justify-center p-4 bg-black/90 backdrop-blur-2xl">
      <div className="relative w-full max-w-lg bg-white dark:bg-[#1c142e] border border-gray-100 dark:border-[#75207D]/20 rounded-[4rem] p-12 shadow-2xl">
        <button onClick={onClose} className="absolute top-10 right-10 text-gray-400 hover:text-[#75207D]"><X className="w-8 h-8" /></button>
        <div className="text-center mb-10">
          <div className="w-16 h-16 bg-[#75207D] rounded-3xl flex items-center justify-center mx-auto mb-6"><Cpu className="text-white w-8 h-8" /></div>
          <h2 className="text-3xl font-black text-gray-900 dark:text-white tracking-tighter uppercase">SUAT-GPT</h2>
          <p className="text-gray-500 text-sm mt-2">{isLogin ? '欢迎认证您的 Agent 身份' : '创建新 Agent 身份卡'}</p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          <input type="text" required placeholder="用户名" value={username} onChange={(e) => setUsername(e.target.value)} className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl px-6 py-5 text-sm font-bold text-gray-900 dark:text-white" />
          <input type="password" required placeholder="密钥" value={password} onChange={(e) => setPassword(e.target.value)} className="w-full bg-gray-50 dark:bg-white/5 border border-gray-100 dark:border-white/10 rounded-2xl px-6 py-5 text-sm font-bold text-gray-900 dark:text-white" />
          {error && <div className="text-red-500 text-xs font-black p-4 bg-red-50 rounded-xl">{error}</div>}
          <button disabled={loading} className="w-full bg-[#75207D] text-white font-black py-5 rounded-2xl active:scale-95 transition-all shadow-xl shadow-[#75207D]/20">
            {loading ? <Loader2 className="w-5 h-5 animate-spin mx-auto" /> : (isLogin ? '开启认证' : '创建身份')}
          </button>
        </form>
        <button onClick={() => setIsLogin(!isLogin)} className="w-full mt-8 text-gray-400 text-[10px] font-black uppercase hover:text-[#75207D] transition-colors tracking-widest">
          {isLogin ? "首次访问？点此开启新身份" : "已有身份？点此快速认证"}
        </button>
      </div>
    </div>
  );
};

/**
 * MAIN APP
 */
const App = () => {
  // 1. 默认设置为 Light 模式
  const [user, setUser] = useState<string | null>(localStorage.getItem('suat_user'));
  const [theme, setTheme] = useState<ThemeType>((localStorage.getItem('suat_theme') as ThemeType) || 'light');
  const [view, setView] = useState<ViewType>('chat');
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState('');
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [model, setModel] = useState<ModelType>('qwen-internal');
  const [isModelMenuOpen, setIsModelMenuOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [selectedCourse, setSelectedCourse] = useState<Course | null>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const modelMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.className = theme;
    localStorage.setItem('suat_theme', theme);
  }, [theme]);

  useEffect(() => {
    if (user) loadHistory();
  }, [user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  const loadHistory = async () => {
    try {
      const res = await apiFetch('/ai/history');
      if (res && res.ok) {
        const history = await res.json();
        setMessages(history.map((m: any) => ({
          id: String(m.id || Math.random()),
          content: m.content || '',
          sender: String(m.sender).toLowerCase() === 'user' ? 'user' : 'ai',
          timestamp: m.timestamp ? new Date(m.timestamp).getTime() : Date.now(),
          isDiary: m.content?.includes('✅ 日记已保存')
        })));
      }
    } catch (e) { console.error('History load failed'); }
  };

  const sendMessage = async () => {
    if (!input.trim() || isStreaming) return;
    const userMessage: Message = { id: Date.now().toString(), sender: 'user', content: input, timestamp: Date.now() };
    setMessages(prev => [...prev, userMessage]);
    const currentInput = input;
    setInput('');
    setIsStreaming(true);

    const aiMessageId = (Date.now() + 1).toString();
    setMessages(prev => [...prev, { id: aiMessageId, sender: 'ai', content: '', timestamp: Date.now(), model }]);

    try {
      if (model === 'gemini-flash') {
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY || '' });
        const streamResponse = await ai.models.generateContentStream({
          model: 'gemini-3-flash-preview',
          contents: currentInput,
        });

        let accumulated = '';
        for await (const chunk of streamResponse) {
          const text = chunk.text;
          if (text) {
            accumulated += text;
            setMessages(prev => prev.map(msg => msg.id === aiMessageId ? { ...msg, content: accumulated } : msg));
          }
        }
      } else {
        const token = localStorage.getItem('suat_token');
        const response = await fetch(`${API_BASE}/ai/chat/stream`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({ message: currentInput, modelKey: model }),
        });

        if (!response.ok || !response.body) throw new Error(`${response.status}`);
        
        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let accumulated = '';
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmedLine = line.trim();
            if (trimmedLine.startsWith('data:')) {
              const content = trimmedLine.slice(5).trim();
              if (content === '[DONE]') break;
              // 后端发来的是原始字符流
              accumulated += content === '' ? '\n' : content;
              setMessages(prev => prev.map(msg => 
                msg.id === aiMessageId ? { 
                  ...msg, 
                  content: accumulated,
                  isDiary: accumulated.includes('✅ 日记已保存')
                } : msg
              ));
            }
          }
        }
      }
    } catch (err: any) {
      setMessages(prev => prev.map(msg => 
        msg.id === aiMessageId ? { ...msg, content: msg.content + `\n\n[系统连接错误: 后端 8080 服务未响应或 API 配置错误。]` } : msg
      ));
    } finally { setIsStreaming(false); }
  };

  const handleDownloadDiary = () => {
    window.open(`${API_BASE}/ai/diary/download/diary_${new Date().toISOString().split('T')[0]}.md`);
  };

  const renderModule = () => {
    switch (view) {
      case 'learning':
        if (selectedCourse) {
          return (
            <div className="p-4 lg:p-8 max-w-5xl mx-auto w-full animate-in slide-in-from-right-4 duration-300 h-full overflow-y-auto pb-32">
              <button onClick={() => setSelectedCourse(null)} className="flex items-center gap-2 text-[#75207D] font-black mb-6 hover:translate-x-[-4px] transition-transform">
                <ArrowLeft className="w-4 h-4" /> 返回列表
              </button>
              <h2 className="text-3xl font-black text-gray-900 dark:text-white mb-8 tracking-tighter">{selectedCourse.title}</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {[
                  { title: '授课课件', icon: <Download className="w-6 h-6" />, color: 'bg-blue-500' },
                  { title: '查看教材', icon: <Book className="w-6 h-6" />, color: 'bg-green-500' },
                  { title: '做作业', icon: <PenTool className="w-6 h-6" />, color: 'bg-[#75207D]', badge: '1 项待办' },
                  { title: 'AI 提问', icon: <MessageCircle className="w-6 h-6" />, color: 'bg-orange-500' },
                ].map((item, idx) => (
                  <div key={idx} className="bg-white dark:bg-white/5 p-8 rounded-[2.5rem] border border-gray-100 dark:border-white/5 flex items-center gap-6 cursor-pointer hover:shadow-xl transition-all group">
                    <div className={`w-14 h-14 rounded-2xl ${item.color} text-white flex items-center justify-center shadow-lg group-hover:scale-110 transition-transform`}>{item.icon}</div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <span className="font-black text-lg text-gray-900 dark:text-white">{item.title}</span>
                        {item.badge && <span className="bg-red-500 text-white text-[10px] px-2 py-0.5 rounded-full font-black">{item.badge}</span>}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        }
        return (
          <div className="p-4 lg:p-8 max-w-6xl mx-auto w-full animate-in fade-in pb-32">
            <h2 className="text-4xl font-black mb-10 flex items-center gap-4 text-gray-900 dark:text-white tracking-tighter">
              <GraduationCap className="w-10 h-10 text-[#75207D]" /> 学习中心
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[
                { id: '1', title: '人工智能导论', code: 'CS101', progress: 75, instructor: '张老师' },
                { id: '2', title: '机器学习实战', code: 'CS202', progress: 45, instructor: '李老师' },
              ].map((course, i) => (
                <div key={i} onClick={() => setSelectedCourse(course as any)} className="bg-white dark:bg-white/5 p-8 rounded-[2.5rem] border hover:border-[#75207D] hover:shadow-xl transition-all cursor-pointer">
                  <span className="text-[10px] font-black text-[#75207D] uppercase tracking-[0.2em]">{course.code}</span>
                  <h3 className="text-xl font-black mt-2 text-gray-900 dark:text-white leading-tight">{course.title}</h3>
                  <div className="mt-8 flex items-center justify-between">
                    <div className="flex-1 bg-gray-100 dark:bg-white/10 h-2 rounded-full mr-4"><div className="bg-[#75207D] h-full rounded-full transition-all" style={{ width: `${course.progress}%` }} /></div>
                    <span className="text-[10px] font-black text-gray-400">{course.progress}%</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      case 'profile':
        return (
          <div className="p-4 lg:p-8 max-w-4xl mx-auto w-full animate-in fade-in pb-32">
             <h2 className="text-4xl font-black mb-10 text-gray-900 dark:text-white tracking-tighter">个人中心</h2>
             {user ? (
               <div className="bg-white dark:bg-white/5 p-10 rounded-[3rem] border flex items-center gap-8 shadow-sm">
                  <div className="w-24 h-24 rounded-full bg-[#75207D] flex items-center justify-center text-4xl font-black text-white shadow-xl shadow-[#75207D]/20">{user.charAt(0).toUpperCase()}</div>
                  <div className="flex-1">
                    <h3 className="text-3xl font-black text-gray-900 dark:text-white tracking-tight">{user}</h3>
                    <p className="text-gray-400 text-xs font-black uppercase tracking-widest mt-1">SUAT-ID: 001258</p>
                  </div>
                  <button onClick={() => { localStorage.removeItem('suat_user'); setUser(null); }} className="p-5 bg-red-50 text-red-500 rounded-3xl hover:bg-red-500 hover:text-white transition-all active:scale-90"><LogOut /></button>
               </div>
             ) : (
               <div className="text-center p-16 bg-gray-50 dark:bg-white/5 rounded-[4rem] border border-dashed border-gray-300">
                  <p className="text-gray-400 mb-8 font-bold">您还未登录身份卡</p>
                  <button onClick={() => setShowAuthModal(true)} className="bg-[#75207D] text-white px-12 py-5 rounded-3xl font-black shadow-2xl shadow-[#75207D]/30 active:scale-95 transition-all">开启认证</button>
               </div>
             )}
          </div>
        );
      default: // CHAT
        return (
          <div className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-4 lg:p-8 space-y-6 custom-scrollbar pb-32">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center space-y-8 animate-in fade-in duration-700">
                  <div className="w-20 h-20 bg-[#75207D] rounded-[1.8rem] flex items-center justify-center shadow-2xl shadow-[#75207D]/40"><Sparkles className="w-10 h-10 text-white" /></div>
                  <h2 className="text-5xl font-black text-gray-900 dark:text-white tracking-tighter">SUAT-GPT</h2>
                  <p className="text-gray-400 text-center max-w-sm font-medium">你好，我是你的校园全栈助手。今天的学习计划是什么？</p>
                </div>
              ) : (
                <div className="max-w-4xl mx-auto w-full space-y-10">
                  {messages.map((msg) => (
                    <div key={msg.id} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-2`}>
                      <div className={`flex items-start gap-4 max-w-[90%] ${msg.sender === 'user' ? 'flex-row-reverse' : ''}`}>
                        <div className={`w-10 h-10 shrink-0 rounded-xl flex items-center justify-center shadow-lg ${msg.sender === 'user' ? 'bg-[#75207D] text-white shadow-[#75207D]/20' : 'bg-white dark:bg-white/10 text-[#75207D]'}`}>
                          {msg.sender === 'user' ? <User size={20} /> : <Cpu size={20} />}
                        </div>
                        <div className={`px-6 py-4 rounded-[1.8rem] shadow-sm text-sm leading-relaxed ${msg.sender === 'user' ? 'bg-[#75207D] !text-white rounded-tr-none' : 'bg-white dark:bg-white/5 text-gray-900 dark:text-gray-100 rounded-tl-none border border-gray-100 dark:border-white/10'}`}>
                           <div className={`prose prose-sm max-w-none whitespace-pre-wrap font-medium ${msg.sender === 'user' ? 'text-white prose-invert' : 'dark:prose-invert text-gray-800 dark:text-gray-100'}`}>
                              {msg.content || <div className="flex gap-1.5"><div className="w-1.5 h-1.5 bg-current rounded-full animate-bounce" /><div className="w-1.5 h-1.5 bg-current rounded-full animate-bounce [animation-delay:0.2s]" /><div className="w-1.5 h-1.5 bg-current rounded-full animate-bounce [animation-delay:0.4s]" /></div>}
                           </div>
                           {msg.isDiary && <button onClick={handleDownloadDiary} className="mt-4 flex items-center gap-2 bg-white/20 hover:bg-white/30 text-white px-4 py-2 rounded-xl text-xs font-black transition-all shadow-sm"><Download size={14}/> 下载今日日记</button>}
                        </div>
                      </div>
                    </div>
                  ))}
                  <div ref={messagesEndRef} />
                </div>
              )}
            </div>
            {/* Input Fixed at Bottom */}
            <div className="fixed bottom-0 md:relative left-0 right-0 p-4 lg:p-6 bg-transparent pointer-events-none">
              <div className="max-w-4xl mx-auto flex items-end gap-3 bg-white dark:bg-[#1c142e] border border-gray-200 dark:border-white/10 rounded-[2.5rem] p-3 shadow-2xl pointer-events-auto">
                <textarea 
                  rows={1} value={input} onChange={(e) => setInput(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && (e.preventDefault(), sendMessage())}
                  placeholder="询问任何关于课程、校园的问题..." 
                  className="flex-1 bg-transparent border-none focus:ring-0 text-gray-900 dark:text-white py-4 px-6 text-sm font-bold resize-none placeholder-gray-400"
                />
                <button 
                  onClick={sendMessage} 
                  disabled={!input.trim() || isStreaming}
                  className={`w-14 h-14 rounded-[1.5rem] flex items-center justify-center shadow-lg transition-all active:scale-90 ${!input.trim() || isStreaming ? 'bg-gray-100 text-gray-400' : 'bg-[#75207D] text-white hover:bg-[#601a65] shadow-[#75207D]/30'}`}
                >
                  {isStreaming ? <Loader2 size={24} className="animate-spin" /> : <Send size={24} />}
                </button>
              </div>
            </div>
          </div>
        );
    }
  };

  return (
    <div className={`flex h-screen overflow-hidden ${theme === 'dark' ? 'bg-[#0a0514] text-white' : 'bg-[#f8f9fa] text-gray-900'} font-sans`}>
      {showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} onAuthSuccess={(t, u) => setUser(u)} />}
      <SettingsModal isOpen={showSettings} onClose={() => setShowSettings(false)} theme={theme} setTheme={setTheme} />
      
      {/* Sidebar */}
      <aside className={`hidden md:flex flex-col bg-white/80 dark:bg-black/20 backdrop-blur-3xl border-r border-gray-200 dark:border-white/5 transition-all duration-300 ${isSidebarOpen ? 'w-80' : 'w-0 overflow-hidden'}`}>
        <div className="p-10 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-4">
             <div className="w-12 h-12 bg-[#75207D] rounded-[1.25rem] flex items-center justify-center shadow-2xl shadow-[#75207D]/30"><Cpu className="text-white w-6 h-6" /></div>
             <span className="font-black text-2xl text-[#75207D] dark:text-white uppercase tracking-tighter">SUAT-GPT</span>
          </div>
          <button onClick={() => setIsSidebarOpen(false)} className="text-gray-400 hover:text-[#75207D] transition-colors"><Layout size={24}/></button>
        </div>
        <nav className="flex-1 p-6 space-y-4">
          {[
            { id: 'chat', name: 'AI 交互终端', icon: <MessageCircle size={20}/> },
            { id: 'learning', name: '课程中心', icon: <GraduationCap size={20}/> },
            { id: 'profile', name: 'Agent 档案', icon: <User size={20}/> },
          ].map(item => (
            <button key={item.id} onClick={() => setView(item.id as any)} className={`w-full flex items-center gap-5 p-5 rounded-[2rem] text-sm font-black transition-all ${view === item.id ? 'bg-[#75207D] text-white shadow-2xl shadow-[#75207D]/30' : 'text-gray-400 hover:bg-[#75207D]/5 hover:text-[#75207D]'}`}>
              {item.icon} <span>{item.name}</span>
            </button>
          ))}
        </nav>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0">
        <header className="h-24 flex items-center justify-between px-8 border-b border-gray-200 dark:border-white/5 bg-white/50 dark:bg-black/20 backdrop-blur-md z-40">
           <div className="flex items-center gap-4">
              {!isSidebarOpen && <button onClick={() => setIsSidebarOpen(true)} className="hidden md:flex p-4 bg-white dark:bg-white/5 rounded-2xl border shadow-sm text-gray-400 hover:text-[#75207D] transition-all"><Layout size={20}/></button>}
              <div className="md:hidden flex items-center gap-3">
                <div className="w-10 h-10 bg-[#75207D] rounded-2xl flex items-center justify-center shadow-lg"><Cpu size={18} className="text-white" /></div>
                <span className="font-black text-xl text-[#75207D] dark:text-white uppercase tracking-tighter">SUAT-GPT</span>
              </div>
           </div>
           
           <div className="flex items-center gap-3 sm:gap-4">
              {/* Model Picker */}
              <div className="relative" ref={modelMenuRef}>
                 <button onClick={() => setIsModelMenuOpen(!isModelMenuOpen)} className="flex items-center gap-3 bg-white dark:bg-white/5 px-5 py-3 rounded-2xl border shadow-sm text-xs font-black tracking-widest text-gray-700 dark:text-gray-200 hover:border-[#75207D] transition-all">
                    <span className="text-[#75207D]">{MODELS.find(m => m.id === model)?.icon}</span>
                    <span className="hidden sm:inline">{MODELS.find(m => m.id === model)?.name}</span>
                    <ChevronDown size={14} className={`transition-transform duration-300 ${isModelMenuOpen ? 'rotate-180 text-[#75207D]' : ''}`}/>
                 </button>
                 {isModelMenuOpen && (
                   <div className="absolute top-full right-0 mt-3 w-64 bg-white dark:bg-[#1c142e] border rounded-[2rem] shadow-2xl p-3 z-50 animate-in zoom-in-95 origin-top-right">
                      <div className="px-5 py-3 text-[10px] font-black text-gray-400 uppercase tracking-widest border-b border-gray-100 dark:border-white/5 mb-2">切换 Agent 模型</div>
                      {MODELS.map(m => (
                        <button key={m.id} onClick={() => { setModel(m.id as any); setIsModelMenuOpen(false); }} className={`w-full flex items-center gap-4 p-4 rounded-2xl text-xs font-black transition-all ${model === m.id ? 'bg-[#75207D] text-white shadow-xl shadow-[#75207D]/20' : 'text-gray-500 hover:bg-gray-50 dark:hover:bg-white/5'}`}>
                           <span className={model === m.id ? 'text-white' : 'text-[#75207D]'}>{m.icon}</span> 
                           {m.name}
                           {model === m.id && <CheckCircle2 size={14} className="ml-auto" />}
                        </button>
                      ))}
                   </div>
                 )}
              </div>
              
              {/* Settings Action */}
              <button 
                onClick={() => setShowSettings(true)}
                className="p-4 bg-white dark:bg-white/5 rounded-2xl border shadow-sm text-gray-400 hover:text-[#75207D] hover:border-[#75207D] transition-all active:scale-90"
              >
                <Settings size={20} />
              </button>
           </div>
        </header>

        <div className="flex-1 overflow-hidden relative">
          {renderModule()}
        </div>
      </main>

      {/* Mobile Nav */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-[100] bg-white/95 dark:bg-[#160d26]/95 backdrop-blur-3xl border-t border-gray-100 dark:border-white/10 px-10 py-6 flex justify-between items-center shadow-[0_-10px_40px_rgba(0,0,0,0.1)]">
        {[
          { id: 'chat', icon: <MessageCircle className="w-7 h-7" /> },
          { id: 'learning', icon: <GraduationCap className="w-7 h-7" /> },
          { id: 'profile', icon: <User className="w-7 h-7" /> },
        ].map(item => (
          <button key={item.id} onClick={() => setView(item.id as any)} className={`transition-all duration-300 active:scale-75 ${view === item.id ? 'text-[#75207D] scale-125' : 'text-gray-300'}`}>
            {item.icon}
          </button>
        ))}
      </nav>
    </div>
  );
};

const root = createRoot(document.getElementById('root')!);
root.render(<App />);
