import React, { useEffect, useState, useRef } from 'react';
import { Mail, Send, User, Clock, CheckCircle2 } from 'lucide-react';
import { listMyDMs, getMyDMThread, replyToDM } from '../api/teleopApi';
import '../styles/user.css';

export default function UserMessages() {
  const [threads, setThreads] = useState([]);
  const [activeClient, setActiveClient] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const scrollRef = useRef(null);

  useEffect(() => {
    loadThreads();
  }, []);

  useEffect(() => {
    if (activeClient) {
      loadThread(activeClient.client_id);
    }
  }, [activeClient]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const loadThreads = async () => {
    try {
      const res = await listMyDMs();
      setThreads(res.data);
      if (res.data.length > 0 && !activeClient) {
        setActiveClient(res.data[0]);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const loadThread = async (clientId) => {
    try {
      const res = await getMyDMThread(clientId);
      setMessages(res.data);
    } catch (err) {
      console.error(err);
    }
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !activeClient) return;

    try {
      const res = await replyToDM(activeClient.client_id, newMessage);
      setMessages([...messages, res.data]);
      setNewMessage('');
      loadThreads(); // Refresh thread list to update last message
    } catch (err) {
      console.error(err);
    }
  };

  if (loading) {
    return (
      <div className="page-layout">
        <div className="page-header">
          <div className="header-icon-wrap">
            <Mail size={24} className="text-primary" />
          </div>
          <div>
            <h2 className="page-title">Direct Messages</h2>
            <p className="page-subtitle">Loading conversations...</p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="page-layout" style={{ height: 'calc(100vh - 120px)', display: 'flex', flexDirection: 'column' }}>
      <div className="page-header">
        <div className="header-icon-wrap">
          <Mail size={24} className="text-primary" />
        </div>
        <div>
          <h2 className="page-title">Direct Messages</h2>
          <p className="page-subtitle">Communicate directly with marketplace clients.</p>
        </div>
      </div>

      <div className="glass-panel" style={{ flex: 1, display: 'flex', overflow: 'hidden', padding: 0 }}>
        {/* Thread List */}
        <div style={{ width: '300px', borderRight: '1px solid var(--border-color)', display: 'flex', flexDirection: 'column', backgroundColor: 'var(--panel-bg)' }}>
          <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)', fontWeight: 600 }}>
            Conversations
          </div>
          <div style={{ flex: 1, overflowY: 'auto' }}>
            {threads.length === 0 ? (
              <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)' }}>
                No messages yet.
              </div>
            ) : (
              threads.map((t) => (
                <div
                  key={t.client_id}
                  onClick={() => setActiveClient(t)}
                  style={{
                    padding: '16px',
                    borderBottom: '1px solid var(--border-color)',
                    cursor: 'pointer',
                    backgroundColor: activeClient?.client_id === t.client_id ? 'var(--highlight-bg, rgba(255,255,255,0.05))' : 'transparent',
                    transition: 'background 0.2s',
                  }}
                  onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'var(--highlight-bg, rgba(255,255,255,0.05))'}
                  onMouseOut={(e) => e.currentTarget.style.backgroundColor = activeClient?.client_id === t.client_id ? 'var(--highlight-bg, rgba(255,255,255,0.05))' : 'transparent'}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '8px' }}>
                    <div style={{ width: '32px', height: '32px', borderRadius: '50%', backgroundColor: 'var(--surface-color)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      <User size={16} />
                    </div>
                    <div style={{ flex: 1, overflow: 'hidden' }}>
                      <div style={{ fontWeight: 500, fontSize: '0.95rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {t.client_name}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                        {t.last_at ? new Date(t.last_at).toLocaleDateString() : ''}
                      </div>
                    </div>
                  </div>
                  <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {t.last_message}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Chat Area */}
        {activeClient ? (
          <div style={{ flex: 1, display: 'flex', flexDirection: 'column', backgroundColor: 'var(--panel-bg)' }}>
            <div style={{ padding: '16px', borderBottom: '1px solid var(--border-color)', display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ width: '40px', height: '40px', borderRadius: '50%', backgroundColor: 'var(--surface-color)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <User size={20} className="text-primary" />
              </div>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.1rem' }}>{activeClient.client_name}</h3>
                <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Client from Marketplace</span>
              </div>
            </div>

            <div ref={scrollRef} style={{ flex: 1, overflowY: 'auto', padding: '24px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {messages.map((m) => {
                const isMine = m.role === 'teleop';
                return (
                  <div key={m.id} style={{ display: 'flex', flexDirection: 'column', alignItems: isMine ? 'flex-end' : 'flex-start' }}>
                    <div
                      style={{
                        maxWidth: '75%',
                        padding: '12px 16px',
                        borderRadius: '16px',
                        backgroundColor: isMine ? 'var(--primary-color)' : 'var(--surface-color)',
                        color: isMine ? '#fff' : 'var(--text-color)',
                        borderBottomRightRadius: isMine ? '4px' : '16px',
                        borderBottomLeftRadius: isMine ? '16px' : '4px',
                        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                      }}
                    >
                      {m.content}
                    </div>
                    <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                      <Clock size={10} />
                      {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                );
              })}
            </div>

            <div style={{ padding: '16px', borderTop: '1px solid var(--border-color)' }}>
              <form onSubmit={handleSend} style={{ display: 'flex', gap: '12px' }}>
                <input
                  type="text"
                  placeholder="Type your message..."
                  value={newMessage}
                  onChange={(e) => setNewMessage(e.target.value)}
                  style={{
                    flex: 1,
                    padding: '12px 16px',
                    borderRadius: '24px',
                    border: '1px solid var(--border-color)',
                    backgroundColor: 'var(--surface-color)',
                    color: 'var(--text-color)',
                    outline: 'none',
                  }}
                />
                <button
                  type="submit"
                  disabled={!newMessage.trim()}
                  className="btn btn-primary"
                  style={{ borderRadius: '24px', padding: '0 24px', display: 'flex', alignItems: 'center', gap: '8px' }}
                >
                  <Send size={18} />
                  <span>Send</span>
                </button>
              </form>
            </div>
          </div>
        ) : (
          <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column', color: 'var(--text-muted)' }}>
            <Mail size={48} style={{ opacity: 0.2, marginBottom: '16px' }} />
            <p>Select a conversation to start messaging</p>
          </div>
        )}
      </div>
    </div>
  );
}
