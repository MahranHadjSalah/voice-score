import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  BookOpen,
  ClipboardPaste,
  FileSpreadsheet,
  FileText,
  PenLine,
  Plus,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  addRagManualEntries,
  deleteRagChunk,
  deleteRagDocument,
  getRagChunks,
  getRagDocuments,
  pasteRagKnowledge,
  uploadRagExcel,
} from '../api/adminApi';

// ── Helpers ────────────────────────────────────────────────────────────────────
const fmtDate = (iso) =>
  iso ? new Date(iso).toLocaleString() : '—';

// ── Tab: Upload files (Excel / CSV / PDF / JSON) ───────────────────────────────
function FileUploadTab({ onSuccess }) {
  const [title, setTitle] = useState('');
  const [knowledgeKind, setKnowledgeKind] = useState('qa');
  const [file, setFile] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!file) return setError('Please select a file.');
    setError('');
    setLoading(true);
    try {
      const fd = new FormData();
      fd.append('title', title || file.name);
      fd.append('knowledge_kind', knowledgeKind);
      fd.append('file', file);
      await uploadRagExcel(fd);
      setTitle('');
      setFile(null);
      if (fileRef.current) fileRef.current.value = '';
      onSuccess('File imported successfully.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Upload failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="rag-form" onSubmit={handleSubmit}>
      <div className="form-group">
        <label className="form-label">Knowledge type</label>
        <div className="rag-kind-row">
          <label className="rag-radio">
            <input
              type="radio"
              name="ragKindUp"
              checked={knowledgeKind === 'qa'}
              onChange={() => setKnowledgeKind('qa')}
            />
            Q&amp;A (problem / solution columns or JSON pairs)
          </label>
          <label className="rag-radio">
            <input
              type="radio"
              name="ragKindUp"
              checked={knowledgeKind === 'general'}
              onChange={() => setKnowledgeKind('general')}
            />
            General knowledge (prose, PDF text, JSON text/sections, spreadsheet text column)
          </label>
        </div>
      </div>

      <p className="text-muted small">
        Files: <strong>.xlsx</strong>, <strong>.xls</strong>, <strong>.csv</strong>, <strong>.pdf</strong>,{' '}
        <strong>.json</strong>. PDF and pasted-style JSON use <em>General</em> mode. Q&amp;A Excel needs{' '}
        <code>problem</code> + <code>solution</code> columns (or question/answer).
      </p>

      <div className="form-group">
        <label className="form-label">Document title</label>
        <input
          className="form-input"
          placeholder="e.g. Product FAQ"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className="form-group">
        <label className="form-label">File</label>
        <div
          className="rag-dropzone"
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files[0];
            if (f) setFile(f);
          }}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.xls,.csv,.pdf,.json"
            style={{ display: 'none' }}
            onChange={(e) => setFile(e.target.files[0] || null)}
          />
          <FileText size={28} />
          {file ? (
            <span>{file.name}</span>
          ) : (
            <span>Click to select or drag &amp; drop a file here</span>
          )}
        </div>
      </div>

      {error && <p className="rag-error">{error}</p>}

      <button className="btn btn-primary" type="submit" disabled={loading || !file}>
        {loading ? <RefreshCw size={14} className="spin-anim" /> : <Upload size={14} />}
        {loading ? 'Importing…' : 'Import File'}
      </button>
    </form>
  );
}

// ── Tab: Paste text (general knowledge) ───────────────────────────────────────
function PasteTextTab({ onSuccess }) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!text.trim()) return setError('Paste some text first.');
    setError('');
    setLoading(true);
    try {
      await pasteRagKnowledge({
        title: title || 'Pasted knowledge',
        text,
        knowledge_kind: 'general',
      });
      setTitle('');
      setText('');
      onSuccess('Pasted text saved as general knowledge.');
    } catch (err) {
      setError(err.response?.data?.detail || 'Save failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="rag-form" onSubmit={handleSubmit}>
      <p className="text-muted small">
        Long text is split into overlapping chunks for retrieval. Use this for policies, glossaries,
        or any prose that is not strict Q&amp;A rows.
      </p>
      <div className="form-group">
        <label className="form-label">Batch title</label>
        <input
          className="form-input"
          placeholder="e.g. Return policy 2025"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>
      <div className="form-group">
        <label className="form-label">Text</label>
        <textarea
          className="form-input rag-textarea"
          rows={12}
          placeholder="Paste content here…"
          value={text}
          onChange={(e) => setText(e.target.value)}
        />
      </div>
      {error && <p className="rag-error">{error}</p>}
      <button className="btn btn-primary" type="submit" disabled={loading}>
        {loading ? <RefreshCw size={14} className="spin-anim" /> : <ClipboardPaste size={14} />}
        {loading ? 'Saving…' : 'Save as knowledge'}
      </button>
    </form>
  );
}

// ── Tab: Manual Entry ──────────────────────────────────────────────────────────
const EMPTY_QA = { problem: '', solution: '' };
const EMPTY_GEN = { content: '' };

function ManualEntryTab({ onSuccess }) {
  const [title, setTitle] = useState('');
  const [knowledgeKind, setKnowledgeKind] = useState('qa');
  const [entries, setEntries] = useState([{ ...EMPTY_QA }]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const resetRows = (kind) => {
    setEntries([kind === 'qa' ? { ...EMPTY_QA } : { ...EMPTY_GEN }]);
  };

  const addRow = () =>
    setEntries((prev) => [...prev, knowledgeKind === 'qa' ? { ...EMPTY_QA } : { ...EMPTY_GEN }]);
  const removeRow = (i) => setEntries((prev) => prev.filter((_, idx) => idx !== i));
  const updateRow = (i, field, value) =>
    setEntries((prev) => prev.map((e, idx) => (idx === i ? { ...e, [field]: value } : e)));

  const handleSubmit = async (e) => {
    e.preventDefault();
    let valid;
    if (knowledgeKind === 'qa') {
      valid = entries.filter((e) => e.problem?.trim() && e.solution?.trim());
    } else {
      valid = entries.filter((e) => (e.content || '').trim());
    }
    if (!valid.length) return setError('Add at least one complete entry.');
    setError('');
    setLoading(true);
    try {
      await addRagManualEntries({
        title: title || 'Manual entries',
        knowledge_kind: knowledgeKind,
        entries: valid,
      });
      setTitle('');
      resetRows(knowledgeKind);
      onSuccess(`${valid.length} entr${valid.length === 1 ? 'y' : 'ies'} saved.`);
    } catch (err) {
      setError(err.response?.data?.detail || 'Save failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form className="rag-form" onSubmit={handleSubmit}>
      <div className="form-group">
        <label className="form-label">Knowledge type</label>
        <div className="rag-kind-row">
          <label className="rag-radio">
            <input
              type="radio"
              name="ragKindMan"
              checked={knowledgeKind === 'qa'}
              onChange={() => {
                setKnowledgeKind('qa');
                resetRows('qa');
              }}
            />
            Q&amp;A rows
          </label>
          <label className="rag-radio">
            <input
              type="radio"
              name="ragKindMan"
              checked={knowledgeKind === 'general'}
              onChange={() => {
                setKnowledgeKind('general');
                resetRows('general');
              }}
            />
            General (one text block per row — long text is chunked)
          </label>
        </div>
      </div>

      <div className="form-group">
        <label className="form-label">Batch title</label>
        <input
          className="form-input"
          placeholder="e.g. Common billing issues"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </div>

      <div className="rag-entries-list">
        {entries.map((entry, i) => (
          <div key={i} className="rag-entry-row">
            <div className="rag-entry-index">{i + 1}</div>
            <div
              className={`rag-entry-fields${knowledgeKind === 'general' ? ' rag-entry-fields-general' : ''}`}
            >
              {knowledgeKind === 'qa' ? (
                <>
                  <textarea
                    className="form-input rag-textarea"
                    placeholder="Problem / Question"
                    value={entry.problem || ''}
                    onChange={(e) => updateRow(i, 'problem', e.target.value)}
                    rows={2}
                  />
                  <textarea
                    className="form-input rag-textarea"
                    placeholder="Solution / Answer"
                    value={entry.solution || ''}
                    onChange={(e) => updateRow(i, 'solution', e.target.value)}
                    rows={2}
                  />
                </>
              ) : (
                <textarea
                  className="form-input rag-textarea"
                  placeholder="Knowledge text (paragraphs, policy, …)"
                  value={entry.content || ''}
                  onChange={(e) => updateRow(i, 'content', e.target.value)}
                  rows={5}
                />
              )}
            </div>
            {entries.length > 1 && (
              <button
                type="button"
                className="rag-remove-btn"
                onClick={() => removeRow(i)}
                title="Remove entry"
              >
                <X size={14} />
              </button>
            )}
          </div>
        ))}
      </div>

      <button type="button" className="btn btn-ghost rag-add-row-btn" onClick={addRow}>
        <Plus size={14} /> Add row
      </button>

      {error && <p className="rag-error">{error}</p>}

      <button className="btn btn-primary" type="submit" disabled={loading}>
        {loading ? <RefreshCw size={14} className="spin-anim" /> : <PenLine size={14} />}
        {loading ? 'Saving…' : 'Save Entries'}
      </button>
    </form>
  );
}

// ── Tab: Manage Documents ──────────────────────────────────────────────────────
function ManageTab({ documents, onRefresh, onViewChunks }) {
  const [deleting, setDeleting] = useState(null);

  const handleDelete = async (id) => {
    if (!window.confirm('Delete this document and all its entries?')) return;
    setDeleting(id);
    try {
      await deleteRagDocument(id);
      onRefresh();
    } catch {
      // silent
    } finally {
      setDeleting(null);
    }
  };

  if (!documents.length) {
    return (
      <div className="empty-state" style={{ padding: '40px 0' }}>
        <BookOpen size={32} />
        <h3>No knowledge documents yet</h3>
        <p>Upload an Excel file or add entries manually.</p>
      </div>
    );
  }

  return (
    <div className="rag-doc-list">
      {documents.map((doc) => (
        <div key={doc.id} className="rag-doc-card">
          <div className="rag-doc-icon">
            {doc.source_type === 'excel' || doc.source_type === 'csv' ? (
              <FileSpreadsheet size={18} />
            ) : doc.source_type === 'pdf' || doc.source_type === 'json' || doc.source_type === 'paste' ? (
              <FileText size={18} />
            ) : (
              <PenLine size={18} />
            )}
          </div>
          <div className="rag-doc-info">
            <div className="rag-doc-title">{doc.title}</div>
            <div className="rag-doc-meta text-muted small">
              {doc.entry_count} entr{doc.entry_count === 1 ? 'y' : 'ies'} ·{' '}
              <span className="rag-kind-badge">{doc.knowledge_kind === 'general' ? 'General' : 'Q&A'}</span>
              {' · '}
              {doc.filename || doc.source_type} · {fmtDate(doc.created_at)}
            </div>
          </div>
          <div className="rag-doc-actions">
            <button
              className="btn btn-ghost"
              onClick={() => onViewChunks(doc)}
              title="View entries"
            >
              View
            </button>
            <button
              className="btn btn-ghost rag-delete-btn"
              onClick={() => handleDelete(doc.id)}
              disabled={deleting === doc.id}
              title="Delete document"
            >
              {deleting === doc.id ? (
                <RefreshCw size={14} className="spin-anim" />
              ) : (
                <Trash2 size={14} />
              )}
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Chunk Detail Modal ─────────────────────────────────────────────────────────
function ChunkModal({ doc, onClose, onChunkDeleted }) {
  const [chunks, setChunks] = useState([]);
  const [loading, setLoading] = useState(true);

  const fetchChunks = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getRagChunks(doc.id);
      setChunks(res.data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [doc.id]);

  useEffect(() => {
    fetchChunks();
  }, [fetchChunks]);

  const handleDelete = async (id) => {
    try {
      await deleteRagChunk(id);
      setChunks((prev) => prev.filter((c) => c.id !== id));
      onChunkDeleted();
    } catch {
      // ignore
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-box rag-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2>{doc.title}</h2>
          <button className="modal-close" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div className="loading-state"><RefreshCw size={20} className="spin-anim" /></div>
        ) : chunks.length === 0 ? (
          <p className="text-muted">No entries found.</p>
        ) : (
          <div className="rag-chunk-list">
            {chunks.map((chunk) => (
              <div key={chunk.id} className="rag-chunk-item">
                <div className="rag-chunk-body">
                  <div className="rag-chunk-problem">
                    <span className="rag-chunk-label">
                      {chunk.chunk_kind === 'general' ? 'Label' : 'Problem'}
                    </span>
                    <p>{chunk.problem}</p>
                  </div>
                  <div className="rag-chunk-solution">
                    <span className="rag-chunk-label">
                      {chunk.chunk_kind === 'general' ? 'Knowledge' : 'Solution'}
                    </span>
                    <p>{chunk.solution}</p>
                  </div>
                </div>
                <button
                  className="rag-remove-btn"
                  onClick={() => handleDelete(chunk.id)}
                  title="Delete entry"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ── Main Page ──────────────────────────────────────────────────────────────────
const TABS = [
  { id: 'upload', label: 'Upload file', icon: FileSpreadsheet },
  { id: 'paste', label: 'Paste text', icon: ClipboardPaste },
  { id: 'manual', label: 'Manual Entry', icon: PenLine },
  { id: 'manage', label: 'Manage', icon: BookOpen },
];

export default function AdminRag() {
  const [activeTab, setActiveTab] = useState('upload');
  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [successMsg, setSuccessMsg] = useState('');
  const [viewingDoc, setViewingDoc] = useState(null);

  const fetchDocuments = useCallback(async () => {
    setLoadingDocs(true);
    try {
      const res = await getRagDocuments();
      setDocuments(res.data);
    } catch {
      // ignore
    } finally {
      setLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  const handleSuccess = (msg) => {
    setSuccessMsg(msg);
    fetchDocuments();
    setActiveTab('manage');
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const totalEntries = documents.reduce((sum, d) => sum + d.entry_count, 0);

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Knowledge Base</h1>
          <p className="page-subtitle">
            Manage the RAG knowledge the AI agent draws from when answering users.
          </p>
        </div>
        <button className="btn btn-ghost" onClick={fetchDocuments} disabled={loadingDocs}>
          <RefreshCw size={14} className={loadingDocs ? 'spin-anim' : ''} />
          Refresh
        </button>
      </div>

      {/* Stats strip */}
      <div className="stats-grid" style={{ marginBottom: 24 }}>
        <div className="stat-card">
          <div className="stat-value">{documents.length}</div>
          <div className="stat-label">Documents</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">{totalEntries}</div>
          <div className="stat-label">Total entries</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">
            {documents.filter((d) => d.knowledge_kind === 'general').length}
          </div>
          <div className="stat-label">General docs</div>
        </div>
        <div className="stat-card">
          <div className="stat-value">
            {documents.filter((d) => d.knowledge_kind === 'qa').length}
          </div>
          <div className="stat-label">Q&amp;A docs</div>
        </div>
      </div>

      {successMsg && (
        <div className="rag-success-banner">
          {successMsg}
        </div>
      )}

      <div className="card">
        {/* Tab bar */}
        <div className="rag-tabs">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                className={`rag-tab ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={15} />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="rag-tab-content">
          {activeTab === 'upload' && <FileUploadTab onSuccess={handleSuccess} />}
          {activeTab === 'paste' && <PasteTextTab onSuccess={handleSuccess} />}
          {activeTab === 'manual' && <ManualEntryTab onSuccess={handleSuccess} />}
          {activeTab === 'manage' && (
            <ManageTab
              documents={documents}
              onRefresh={fetchDocuments}
              onViewChunks={(doc) => setViewingDoc(doc)}
            />
          )}
        </div>
      </div>

      {viewingDoc && (
        <ChunkModal
          doc={viewingDoc}
          onClose={() => setViewingDoc(null)}
          onChunkDeleted={fetchDocuments}
        />
      )}
    </div>
  );
}
