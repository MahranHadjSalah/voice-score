import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  ChevronDown,
  ChevronUp,
  FileText,
  MessageSquare,
  RefreshCw,
  Send,
  Sparkles,
  Zap,
} from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { sendManagerAgentMessage } from '../api/managerApi';
import { useAuth } from '../../../shared/auth/AuthContext';
import OpenAIUsageBadge from '../../../shared/components/OpenAIUsageBadge';

const STARTERS = [
  { text: 'What should an agent say when a customer asks about billing delays?', icon: Zap },
  { text: 'Summarize the return policy for a new support operator.', icon: FileText },
  { text: 'How should we handle an unresolved technical ticket?', icon: MessageSquare },
];

function MessageBubble({ msg, managerName }) {
  const isUser = msg.role === 'user';
  const [showSources, setShowSources] = useState(false);
  const hasSources = msg.sources && msg.sources.length > 0;

  return (
    <div className={`ma-msg ${isUser ? 'ma-msg--user' : 'ma-msg--bot'}`}>
      <div className="ma-msg-avatar">
        {isUser
          ? <span>{managerName?.[0]?.toUpperCase() || 'M'}</span>
          : <Bot size={16} />
        }
      </div>
      <div className="ma-msg-content">
        <div className="ma-msg-meta">
          <strong>{isUser ? managerName || 'You' : 'Alex'}</strong>
          <span>{new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
        </div>
        <div className="ma-msg-bubble">
          {isUser ? msg.content : <ReactMarkdown>{msg.content}</ReactMarkdown>}
        </div>
        {!isUser && <OpenAIUsageBadge usage={msg.openai_usage} />}
        {!isUser && hasSources && (
          <div className="ma-sources">
            <button className="ma-sources-toggle" onClick={() => setShowSources(v => !v)} type="button">
              {showSources ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
              {showSources ? 'Hide' : 'Show'} {msg.sources.length} source{msg.sources.length > 1 ? 's' : ''}
            </button>
            {showSources && (
              <div className="ma-sources-list">
                {msg.sources.map((src, i) => (
                  <div key={i} className="ma-source-card">
                    <div className="ma-source-section">
                      <span className="ma-source-label">Problem</span>
                      <p>{src.problem}</p>
                    </div>
                    <div className="ma-source-section">
                      <span className="ma-source-label">Solution</span>
                      <p>{src.solution}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function TypingIndicator() {
  return (
    <div className="ma-msg ma-msg--bot">
      <div className="ma-msg-avatar"><Bot size={16} /></div>
      <div className="ma-msg-content">
        <div className="ma-msg-meta"><strong>Alex</strong></div>
        <div className="ma-msg-bubble ma-typing">
          <span /><span /><span />
        </div>
      </div>
    </div>
  );
}

export default function ManagerAgent() {
  const { managerUser } = useAuth();
  const name = managerUser?.first_name || 'Manager';
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const bottomRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSend = async (preset) => {
    const text = (preset || input).trim();
    if (!text || loading) return;

    setMessages(prev => [...prev, { role: 'user', content: text }]);
    setInput('');
    setLoading(true);

    const history = messages.map(m => ({ role: m.role, content: m.content }));

    try {
      const res = await sendManagerAgentMessage(text, history);
      setMessages(prev => [
        ...prev,
        {
          role: 'assistant',
          content: res.data.reply,
          sources: res.data.sources,
          openai_usage: res.data.openai_usage || null,
        },
      ]);
    } catch {
      setMessages(prev => [
        ...prev,
        { role: 'assistant', content: "Sorry, I couldn't process that request." },
      ]);
    } finally {
      setLoading(false);
      inputRef.current?.focus();
    }
  };

  const resetChat = () => {
    setMessages([]);
    setInput('');
    inputRef.current?.focus();
  };

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const isEmpty = messages.length === 0 && !loading;

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      gap: 16,
      height: 'calc(100vh - 116px)',
      maxWidth: 1400,
      width: '100%',
      margin: '0 auto',
    }}>
      {/* Page header */}
      <header className="ak-header" style={{ flexShrink: 0 }}>
        <div className="ak-header-left">
          <div className="ak-header-icon"><Bot size={20} /></div>
          <div>
            <h1>AI Support Agent</h1>
            <p>Talk to Alex, the AI agent powered by your organization knowledge base.</p>
          </div>
        </div>
        <button className="admin-btn admin-btn-secondary" onClick={resetChat} type="button">
          <RefreshCw size={14} />
          New chat
        </button>
      </header>

      {/* Chat frame */}
      <div className="ma-chat-frame" style={{ flex: 1, minHeight: 0 }}>
        {/* Inner agent header */}
        <div className="ma-header">
          <div className="ma-header-left">
            <div className="ma-header-avatar">
              <Bot size={22} />
              <span className="ma-header-pulse" />
            </div>
            <div>
              <h2 className="ma-header-name">Alex</h2>
              <span className="ma-header-status">
                <span className="ma-dot" />
                Knowledge agent &middot; Test mode
              </span>
            </div>
          </div>
        </div>

        {/* Messages or empty state */}
        <div className="ma-messages">
          {isEmpty && (
            <div className="ma-empty">
              <div className="ma-empty-orb">
                <Sparkles size={32} />
              </div>
              <h3>Test the knowledge base</h3>
              <p>Ask Alex anything to verify how the AI agent responds to your operators and customers.</p>
              <div className="ma-starters">
                {STARTERS.map(({ text, icon: Icon }) => (
                  <button key={text} className="ma-starter" onClick={() => handleSend(text)} disabled={loading} type="button">
                    <Icon size={15} />
                    <span>{text}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg, i) => (
            <MessageBubble key={i} msg={msg} managerName={name} />
          ))}
          {loading && <TypingIndicator />}
          <div ref={bottomRef} />
        </div>

        {/* Input bar */}
        <div className="ma-input-bar">
          <div className="ma-input-wrap">
            <textarea
              ref={inputRef}
              className="ma-input"
              placeholder="Ask a question to test the knowledge base..."
              value={input}
              onChange={e => setInput(e.target.value)}
              onKeyDown={handleKey}
              rows={1}
              disabled={loading}
            />
            <button
              className="ma-send-btn"
              onClick={() => handleSend()}
              disabled={loading || !input.trim()}
              aria-label="Send"
              type="button"
            >
              {loading ? <RefreshCw size={18} className="spin-anim" /> : <Send size={18} />}
            </button>
          </div>
          <span className="ma-input-hint">
            Alex answers from your uploaded knowledge base documents.
          </span>
        </div>
      </div>
    </div>
  );
}
