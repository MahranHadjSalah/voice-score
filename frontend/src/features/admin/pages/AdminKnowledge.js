import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Brain,
  CheckCircle2,
  ClipboardPaste,
  FileText,
  Loader,
  PenLine,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  addRagManualEntries,
  deleteRagDocument,
  getPublicUserAgentPrompt,
  getRagDocuments,
  pasteRagKnowledge,
  updatePublicUserAgentPrompt,
  uploadRagExcel,
} from '../api/adminApi';

const PROMPT_TEMPLATE = `You are the public sales and client AI agent for VoiceScore.

Audience:
- Visitors on the no-login /agent page (sales / chat).
- Signed-in clients on /user/agent (client portal chat).
- You are NOT the téléopérateur or manager support agent — those use the technical knowledge base.

Your function:
- Sell the product, explain features clearly, and chat with prospects and clients.
- Stay practical, concise, friendly, and in English unless the user asks for another language.

Product scope:
- VoiceScore provides voice intelligence, AI support, and téléopérateur marketplace services.
- B2B clients use accounts for operator browsing and direct messages.
- Normal users can talk with this public AI agent without an account.

Forbidden:
- Do not pretend to be a human téléopérateur.
- Do not promise prices, contracts, legal terms, or account changes unless present in knowledge.
- Do not answer outside the product/sales scope. Politely redirect or offer escalation.`;

function UploadCard({ onDone }) {
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [title, setTitle] = useState('');
  const [knowledgeKind, setKnowledgeKind] = useState('qa');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (!file) return setError('Select a file first.');
    setError('');
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('title', title || file.name);
      fd.append('knowledge_kind', knowledgeKind);
      fd.append('file', file);
      await uploadRagExcel(fd);
      setFile(null);
      setTitle('');
      if (fileRef.current) fileRef.current.value = '';
      onDone('Knowledge file imported.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Upload failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="admin-knowledge-card" onSubmit={submit}>
      <div className="admin-panel-head compact">
        <div>
          <span className="admin-section-label">Import</span>
          <h2>Upload knowledge</h2>
        </div>
        <Upload size={20} />
      </div>
      <label className="admin-field">
        <span>Document title</span>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Product FAQ" />
      </label>
      <div className="admin-choice-row">
        <button type="button" className={knowledgeKind === 'qa' ? 'active' : ''} onClick={() => setKnowledgeKind('qa')}>Q&A</button>
        <button type="button" className={knowledgeKind === 'general' ? 'active' : ''} onClick={() => setKnowledgeKind('general')}>General</button>
      </div>
      <div className="admin-dropzone" onClick={() => fileRef.current?.click()}>
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv,.pdf,.json"
          hidden
          onChange={(event) => setFile(event.target.files[0] || null)}
        />
        <FileText size={24} />
        <strong>{file ? file.name : 'Choose file'}</strong>
        <span>XLSX, CSV, PDF or JSON</span>
      </div>
      {error && <div className="admin-alert error">{error}</div>}
      <button className="admin-btn admin-btn-primary" disabled={loading || !file}>
        {loading ? <Loader size={16} className="spin-anim" /> : <Upload size={16} />}
        Import file
      </button>
    </form>
  );
}

function PasteCard({ onDone }) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (!text.trim()) return setError('Paste knowledge text first.');
    setError('');
    setLoading(true);
    try {
      await pasteRagKnowledge({ title: title || 'Pasted knowledge', text, knowledge_kind: 'general' });
      setTitle('');
      setText('');
      onDone('Pasted knowledge saved.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Save failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="admin-knowledge-card" onSubmit={submit}>
      <div className="admin-panel-head compact">
        <div>
          <span className="admin-section-label">Paste</span>
          <h2>Add article text</h2>
        </div>
        <ClipboardPaste size={20} />
      </div>
      <label className="admin-field">
        <span>Batch title</span>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Support policy" />
      </label>
      <label className="admin-field">
        <span>Knowledge text</span>
        <textarea value={text} onChange={(event) => setText(event.target.value)} rows={8} placeholder="Paste policy, FAQ, or product content..." />
      </label>
      {error && <div className="admin-alert error">{error}</div>}
      <button className="admin-btn admin-btn-primary" disabled={loading}>
        {loading ? <Loader size={16} className="spin-anim" /> : <Save size={16} />}
        Save text
      </button>
    </form>
  );
}

function ManualCard({ onDone }) {
  const [title, setTitle] = useState('');
  const [problem, setProblem] = useState('');
  const [solution, setSolution] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const submit = async (event) => {
    event.preventDefault();
    if (!problem.trim() || !solution.trim()) return setError('Add both question and answer.');
    setError('');
    setLoading(true);
    try {
      await addRagManualEntries({
        title: title || 'Manual knowledge',
        knowledge_kind: 'qa',
        entries: [{ problem, solution }],
      });
      setTitle('');
      setProblem('');
      setSolution('');
      onDone('Manual Q&A saved.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Save failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="admin-knowledge-card" onSubmit={submit}>
      <div className="admin-panel-head compact">
        <div>
          <span className="admin-section-label">Manual</span>
          <h2>New Q&A entry</h2>
        </div>
        <PenLine size={20} />
      </div>
      <label className="admin-field">
        <span>Batch title</span>
        <input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Billing answers" />
      </label>
      <label className="admin-field">
        <span>Question / problem</span>
        <textarea value={problem} onChange={(event) => setProblem(event.target.value)} rows={4} />
      </label>
      <label className="admin-field">
        <span>Answer / solution</span>
        <textarea value={solution} onChange={(event) => setSolution(event.target.value)} rows={4} />
      </label>
      {error && <div className="admin-alert error">{error}</div>}
      <button className="admin-btn admin-btn-primary" disabled={loading}>
        {loading ? <Loader size={16} className="spin-anim" /> : <Plus size={16} />}
        Save Q&A
      </button>
    </form>
  );
}

function PromptPanel() {
  const [prompt, setPrompt] = useState('');
  const [savedPrompt, setSavedPrompt] = useState('');
  const [updatedAt, setUpdatedAt] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const changed = prompt !== savedPrompt;

  const load = async () => {
    setLoading(true);
    setMessage('');
    try {
      const res = await getPublicUserAgentPrompt();
      setPrompt(res.data.prompt || '');
      setSavedPrompt(res.data.prompt || '');
      setUpdatedAt(res.data.updated_at || null);
    } catch {
      setMessage('Unable to load prompt.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const save = async (event) => {
    event.preventDefault();
    if (!prompt.trim() || saving) return;
    setSaving(true);
    setMessage('');
    try {
      const res = await updatePublicUserAgentPrompt(prompt.trim());
      setPrompt(res.data.prompt || prompt.trim());
      setSavedPrompt(res.data.prompt || prompt.trim());
      setUpdatedAt(res.data.updated_at || null);
      setMessage('Prompt saved.');
    } catch {
      setMessage('Unable to save prompt.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="admin-panel admin-prompt-panel" onSubmit={save}>
      <div className="admin-panel-head">
        <div>
          <span className="admin-section-label">Sales / client agent</span>
          <h2>Prompt instructions</h2>
          <p>Controls the public sales chat at <code>/agent</code> and the client portal agent at <code>/user/agent</code>. Does <strong>not</strong> affect the téléopérateur or manager support agents.</p>
        </div>
        <Bot size={24} />
      </div>
      <div className="admin-prompt-meta">
        <span>{prompt.length} characters</span>
        <span>{changed ? 'Draft changes' : 'Saved'}</span>
        <span>{updatedAt ? new Date(updatedAt).toLocaleString() : 'Not saved yet'}</span>
      </div>
      {loading ? (
        <div className="admin-empty-state compact"><Loader className="spin-anim" size={24} /></div>
      ) : (
        <textarea
          className="admin-prompt-editor"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          rows={18}
        />
      )}
      {message && <div className={`admin-alert ${message.includes('Unable') ? 'error' : 'success'}`}>{message}</div>}
      <div className="admin-prompt-actions">
        <button className="admin-btn admin-btn-secondary" type="button" onClick={() => setPrompt(PROMPT_TEMPLATE)} disabled={loading || saving}>
          Use template
        </button>
        <button className="admin-btn admin-btn-primary" type="submit" disabled={!changed || !prompt.trim() || saving}>
          {saving ? <Loader size={16} className="spin-anim" /> : <Save size={16} />}
          Save prompt
        </button>
      </div>
    </form>
  );
}

const AK_SECTIONS = [
  { id: 'library', label: 'Library',       icon: BookOpen },
  { id: 'upload',  label: 'Upload File',   icon: Upload },
  { id: 'paste',   label: 'Paste Text',    icon: ClipboardPaste },
  { id: 'manual',  label: 'New Q&A',       icon: PenLine },
  { id: 'prompt',  label: 'Agent Prompt',  icon: Bot },
];

export default function AdminKnowledge() {
  const [section, setSection] = useState('library');
  const [documents, setDocuments] = useState([]);
  const [message, setMessage] = useState('');
  const [loadingDocs, setLoadingDocs] = useState(false);

  const loadDocuments = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const res = await getRagDocuments();
      setDocuments(res.data);
    } catch {
      // keep current documents
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => { loadDocuments(); }, [loadDocuments]);

  const done = (text) => {
    setMessage(text);
    loadDocuments();
    setSection('library');
    window.setTimeout(() => setMessage(''), 3500);
  };

  const removeDoc = async (doc) => {
    if (!window.confirm(`Delete "${doc.title}"?`)) return;
    await deleteRagDocument(doc.id);
    loadDocuments();
  };

  const totals = useMemo(() => {
    const entries = documents.reduce((sum, doc) => sum + (doc.entry_count || 0), 0);
    return { documents: documents.length, entries, qa: documents.filter((doc) => doc.knowledge_kind === 'qa').length };
  }, [documents]);

  return (
    <div className="admin-page ak-page">
      {/* ── Compact header row ── */}
      <header className="ak-header">
        <div className="ak-header-left">
          <div className="ak-header-icon"><Brain size={20} /></div>
          <div>
            <h1>AI Knowledge Center</h1>
            <p>Manage knowledge base entries and the public agent prompt.</p>
          </div>
        </div>
        <button className="admin-btn admin-btn-secondary" onClick={loadDocuments} disabled={loadingDocs}>
          <RefreshCw size={14} className={loadingDocs ? 'spin-anim' : ''} />
          Refresh
        </button>
      </header>

      {/* ── Stats row ── */}
      <div className="ak-stats">
        <div className="ak-stat">
          <FileText size={16} />
          <strong>{totals.documents}</strong>
          <span>Documents</span>
        </div>
        <div className="ak-stat">
          <CheckCircle2 size={16} />
          <strong>{totals.entries}</strong>
          <span>Entries</span>
        </div>
        <div className="ak-stat">
          <Bot size={16} />
          <strong>{totals.qa}</strong>
          <span>Q&A docs</span>
        </div>
      </div>

      {message && <div className="ak-toast">{message}</div>}

      {/* ── Main layout: sidebar nav + content ── */}
      <div className="ak-layout">
        <nav className="ak-nav">
          {AK_SECTIONS.map((s) => {
            const Icon = s.icon;
            return (
              <button
                key={s.id}
                type="button"
                className={`ak-nav-item ${section === s.id ? 'active' : ''}`}
                onClick={() => setSection(s.id)}
              >
                <Icon size={16} />
                <span>{s.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="ak-content">
          {section === 'library' && (
            <>
              <div className="ak-content-head">
                <h2>Knowledge Library</h2>
                <p>All imported documents and manual entries. Click delete to remove a document and its entries.</p>
              </div>
              {documents.length > 0 ? (
                <div className="ak-doc-list">
                  {documents.map((doc) => (
                    <div key={doc.id} className="ak-doc-row">
                      <div className="ak-doc-icon">
                        <FileText size={16} />
                      </div>
                      <div className="ak-doc-info">
                        <strong>{doc.title}</strong>
                        <small>{doc.entry_count} entries · {doc.knowledge_kind === 'general' ? 'General' : 'Q&A'} · {doc.source_type || 'manual'}</small>
                      </div>
                      <button className="ak-doc-delete" onClick={() => removeDoc(doc)} type="button" title="Delete">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ak-empty">
                  <BookOpen size={32} />
                  <strong>No knowledge yet</strong>
                  <p>Use the sections on the left to import files, paste text, or add Q&A entries.</p>
                </div>
              )}
            </>
          )}

          {section === 'upload' && (
            <>
              <div className="ak-content-head">
                <h2>Upload Knowledge File</h2>
                <p>Import <strong>.xlsx</strong>, <strong>.csv</strong>, <strong>.pdf</strong>, or <strong>.json</strong> files. Q&A files need <code>problem</code> + <code>solution</code> columns.</p>
              </div>
              <UploadCard onDone={done} />
            </>
          )}

          {section === 'paste' && (
            <>
              <div className="ak-content-head">
                <h2>Paste Article Text</h2>
                <p>Long text is automatically split into overlapping chunks for retrieval. Use this for policies, glossaries, or product content.</p>
              </div>
              <PasteCard onDone={done} />
            </>
          )}

          {section === 'manual' && (
            <>
              <div className="ak-content-head">
                <h2>New Q&A Entry</h2>
                <p>Add a single question and answer pair to the knowledge base.</p>
              </div>
              <ManualCard onDone={done} />
            </>
          )}

          {section === 'prompt' && (
            <>
              <div className="ak-content-head">
                <h2>Public Agent Prompt</h2>
                <p>Controls the sales chat at <code>/agent</code> and the client portal at <code>/user/agent</code>. Does <strong>not</strong> affect support agents.</p>
              </div>
              <PromptPanel />
            </>
          )}
        </div>
      </div>
    </div>
  );
}
