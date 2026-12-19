import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  Brain,
  CheckCircle2,
  ClipboardPaste,
  ClipboardList,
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
  getKnowledgeTickets,
  getRagChunks,
  getRagDocuments,
  pasteRagKnowledge,
  resolveKnowledgeTicket,
  uploadRagExcel,
} from '../api/managerApi';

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

function TicketsTab({ tickets, loading, onResolve }) {
  const [activeTicketId, setActiveTicketId] = useState(null);
  const [formState, setFormState] = useState({});
  const [savingId, setSavingId] = useState(null);
  const [filter, setFilter] = useState('open');

  const visibleTickets = tickets.filter((ticket) => {
    if (filter === 'all') return true;
    return ticket.status === filter;
  });

  const updateField = (ticketId, field, value) => {
    setFormState((prev) => ({
      ...prev,
      [ticketId]: {
        ...(prev[ticketId] || {}),
        [field]: value,
      },
    }));
  };

  const getFieldValue = (ticket, field) => {
    const state = formState[ticket.id] || {};
    if (field === 'problem') return state.problem ?? ticket.problem ?? '';
    if (field === 'solution') return state.solution ?? ticket.resolution_solution ?? '';
    if (field === 'notes') return state.notes ?? ticket.resolution_notes ?? '';
    return '';
  };

  const handleResolve = async (ticket) => {
    const problem = getFieldValue(ticket, 'problem').trim();
    const solution = getFieldValue(ticket, 'solution').trim();
    const notes = getFieldValue(ticket, 'notes').trim();
    if (!problem || !solution) {
      return;
    }

    setSavingId(ticket.id);
    try {
      await onResolve(ticket.id, {
        title: ticket.title || problem.slice(0, 120),
        problem,
        solution,
        notes: notes || null,
      });
      setActiveTicketId(null);
    } finally {
      setSavingId(null);
    }
  };

  if (loading) {
    return (
      <div className="loading-state">
        <RefreshCw size={20} className="spin-anim" />
      </div>
    );
  }

  if (!tickets.length) {
    return (
      <div className="empty-state" style={{ padding: '40px 0' }}>
        <ClipboardList size={32} />
        <h3>No manager tickets yet</h3>
        <p>Unresolved teleoperator issues will appear here for completion.</p>
      </div>
    );
  }

  return (
    <div className="rag-ticket-shell">
      <div className="mgr-filter-bar">
        {[
          ['open', 'Open'],
          ['resolved', 'Resolved'],
          ['all', 'All'],
        ].map(([value, label]) => (
          <button
            key={value}
            type="button"
            className={`mgr-filter-btn ${filter === value ? 'active' : ''}`}
            onClick={() => setFilter(value)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="rag-ticket-list">
        {visibleTickets.map((ticket) => {
          const isResolved = ticket.status === 'resolved';
          const isActive = activeTicketId === ticket.id;
          const sources = ticket.last_sources || [];

          return (
            <div key={ticket.id} className="rag-ticket-card">
              <div className="rag-ticket-top">
                <div>
                  <div className="rag-ticket-title-row">
                    <strong>{ticket.title || ticket.problem}</strong>
                    <span className={`rag-ticket-badge ${isResolved ? 'resolved' : 'open'}`}>
                      {isResolved ? 'Resolved' : 'Open'}
                    </span>
                  </div>
                  <div className="rag-ticket-meta text-muted small">
                    Requested by {ticket.requester?.name || ticket.requester?.email || 'Teleoperator'}
                    {' · '}
                    {fmtDate(ticket.created_at)}
                    {ticket.manager?.name ? ` · Resolved by ${ticket.manager.name}` : ''}
                  </div>
                </div>

                <button
                  type="button"
                  className="btn btn-ghost"
                  onClick={() => setActiveTicketId((prev) => (prev === ticket.id ? null : ticket.id))}
                >
                  {isActive ? 'Hide details' : isResolved ? 'View ticket' : 'Resolve ticket'}
                </button>
              </div>

              <div className="rag-ticket-summary">
                <div>
                  <span className="rag-ticket-label">Problem</span>
                  <p>{ticket.problem}</p>
                </div>
                {ticket.details ? (
                  <div>
                    <span className="rag-ticket-label">Teleoperator notes</span>
                    <p>{ticket.details}</p>
                  </div>
                ) : null}
              </div>

              {isActive ? (
                <div className="rag-ticket-detail">
                  {ticket.last_agent_reply ? (
                    <div className="rag-ticket-context">
                      <span className="rag-ticket-label">Last Alex reply</span>
                      <p>{ticket.last_agent_reply}</p>
                    </div>
                  ) : null}

                  {ticket.conversation_excerpt?.length ? (
                    <div className="rag-ticket-context">
                      <span className="rag-ticket-label">Recent conversation</span>
                      <div className="rag-ticket-history">
                        {ticket.conversation_excerpt.slice(-4).map((item, index) => (
                          <div key={`${ticket.id}-history-${index}`} className="rag-ticket-history-item">
                            <strong>{item.role === 'assistant' ? 'Alex' : 'Teleoperator'}</strong>
                            <p>{item.content}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {sources.length ? (
                    <div className="rag-ticket-context">
                      <span className="rag-ticket-label">Last matched sources</span>
                      <div className="rag-ticket-sources">
                        {sources.map((source, index) => (
                          <div key={`${ticket.id}-source-${index}`} className="rag-ticket-source">
                            <strong>{source.problem}</strong>
                            <p>{source.solution}</p>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rag-ticket-context rag-ticket-context-warning">
                      <span className="rag-ticket-label">Knowledge result</span>
                      <p>No strong RAG match was returned for this issue, so the manager should complete the final solution.</p>
                    </div>
                  )}

                  {isResolved ? (
                    <div className="rag-ticket-resolution">
                      <div>
                        <span className="rag-ticket-label">Final solution</span>
                        <p>{ticket.resolution_solution}</p>
                      </div>
                      {ticket.resolution_notes ? (
                        <div>
                          <span className="rag-ticket-label">Manager notes</span>
                          <p>{ticket.resolution_notes}</p>
                        </div>
                      ) : null}
                    </div>
                  ) : (
                    <div className="rag-ticket-editor">
                      <div className="rag-ticket-editor-grid">
                        <div className="form-group">
                          <label className="form-label">Resolved problem</label>
                          <textarea
                            className="form-input rag-ticket-textarea"
                            rows={3}
                            value={getFieldValue(ticket, 'problem')}
                            onChange={(event) => updateField(ticket.id, 'problem', event.target.value)}
                            placeholder="Normalize the ticket problem for the knowledge base..."
                          />
                        </div>
                        <div className="form-group">
                          <label className="form-label">Solution to store in RAG</label>
                          <textarea
                            className="form-input rag-ticket-textarea"
                            rows={5}
                            value={getFieldValue(ticket, 'solution')}
                            onChange={(event) => updateField(ticket.id, 'solution', event.target.value)}
                            placeholder="Write the final solution the teleoperator should use next time..."
                          />
                        </div>
                      </div>
                      <div className="form-group">
                        <label className="form-label">Manager notes</label>
                        <textarea
                          className="form-input rag-ticket-textarea"
                          rows={3}
                          value={getFieldValue(ticket, 'notes')}
                          onChange={(event) => updateField(ticket.id, 'notes', event.target.value)}
                          placeholder="Optional implementation notes, root cause, or escalation details..."
                        />
                      </div>
                      <div className="rag-ticket-actions">
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={() => handleResolve(ticket)}
                          disabled={savingId === ticket.id || !getFieldValue(ticket, 'problem').trim() || !getFieldValue(ticket, 'solution').trim()}
                        >
                          {savingId === ticket.id ? (
                            <RefreshCw size={14} className="spin-anim" />
                          ) : (
                            <CheckCircle2 size={14} />
                          )}
                          Resolve and add to knowledge
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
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
const AK_SECTIONS = [
  { id: 'library',  label: 'Library',       icon: BookOpen },
  { id: 'upload',   label: 'Upload File',   icon: FileSpreadsheet },
  { id: 'paste',    label: 'Paste Text',    icon: ClipboardPaste },
  { id: 'manual',   label: 'Manual Entry',  icon: PenLine },
  { id: 'tickets',  label: 'Tickets',       icon: ClipboardList },
];

export default function ManagerKnowledge() {
  const [section, setSection] = useState('library');
  const [documents, setDocuments] = useState([]);
  const [loadingDocs, setLoadingDocs] = useState(true);
  const [tickets, setTickets] = useState([]);
  const [loadingTickets, setLoadingTickets] = useState(true);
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

  useEffect(() => { fetchDocuments(); }, [fetchDocuments]);

  const fetchTickets = useCallback(async () => {
    setLoadingTickets(true);
    try {
      const res = await getKnowledgeTickets('all');
      setTickets(res.data);
    } catch {
      // ignore
    } finally {
      setLoadingTickets(false);
    }
  }, []);

  useEffect(() => { fetchTickets(); }, [fetchTickets]);

  const handleSuccess = (msg, nextSection = 'library') => {
    setSuccessMsg(msg);
    fetchDocuments();
    fetchTickets();
    setSection(nextSection);
    setTimeout(() => setSuccessMsg(''), 4000);
  };

  const handleResolveTicket = async (ticketId, payload) => {
    await resolveKnowledgeTicket(ticketId, payload);
    handleSuccess('Ticket resolved and added to the knowledge base.', 'tickets');
  };

  const removeDoc = async (doc) => {
    if (!window.confirm(`Delete "${doc.title}" and all its entries?`)) return;
    await deleteRagDocument(doc.id);
    fetchDocuments();
  };

  const totals = useMemo(() => {
    const entries = documents.reduce((sum, d) => sum + (d.entry_count || 0), 0);
    return {
      documents: documents.length,
      entries,
      qa: documents.filter((d) => d.knowledge_kind === 'qa').length,
      openTickets: tickets.filter((t) => t.status === 'open').length,
    };
  }, [documents, tickets]);

  return (
    <div className="admin-page ak-page">
      <header className="ak-header">
        <div className="ak-header-left">
          <div className="ak-header-icon"><Brain size={20} /></div>
          <div>
            <h1>Knowledge Base</h1>
            <p>Upload, paste, or enter Q&amp;A and general knowledge for the AI agent.</p>
          </div>
        </div>
        <button
          className="admin-btn admin-btn-secondary"
          onClick={() => { fetchDocuments(); fetchTickets(); }}
          disabled={loadingDocs || loadingTickets}
        >
          <RefreshCw size={14} className={(loadingDocs || loadingTickets) ? 'spin-anim' : ''} />
          Refresh
        </button>
      </header>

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
          <span>Q&amp;A docs</span>
        </div>
        <div className="ak-stat">
          <ClipboardList size={16} />
          <strong>{totals.openTickets}</strong>
          <span>Open tickets</span>
        </div>
      </div>

      {successMsg && <div className="ak-toast">{successMsg}</div>}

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
              {loadingDocs ? (
                <div className="loading-state"><RefreshCw size={20} className="spin-anim" /></div>
              ) : documents.length > 0 ? (
                <div className="ak-doc-list">
                  {documents.map((doc) => (
                    <div key={doc.id} className="ak-doc-row">
                      <div className="ak-doc-icon"><FileText size={16} /></div>
                      <div className="ak-doc-info">
                        <strong>{doc.title}</strong>
                        <small>
                          {doc.entry_count} entr{doc.entry_count === 1 ? 'y' : 'ies'} · {doc.knowledge_kind === 'general' ? 'General' : 'Q&A'} · {doc.filename || doc.source_type}
                        </small>
                      </div>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <button className="btn btn-ghost btn-sm" type="button" onClick={() => setViewingDoc(doc)}>
                          View
                        </button>
                        <button className="ak-doc-delete" type="button" onClick={() => removeDoc(doc)} title="Delete">
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="ak-empty">
                  <BookOpen size={32} />
                  <strong>No knowledge yet</strong>
                  <p>Use the sections on the left to import files, paste text, or add entries.</p>
                </div>
              )}
            </>
          )}

          {section === 'upload' && (
            <>
              <div className="ak-content-head">
                <h2>Upload Knowledge File</h2>
                <p>Import <strong>.xlsx</strong>, <strong>.csv</strong>, <strong>.pdf</strong>, or <strong>.json</strong> files. Q&amp;A files need <code>problem</code> + <code>solution</code> columns.</p>
              </div>
              <FileUploadTab onSuccess={handleSuccess} />
            </>
          )}

          {section === 'paste' && (
            <>
              <div className="ak-content-head">
                <h2>Paste Article Text</h2>
                <p>Long text is automatically split into overlapping chunks for retrieval. Use for policies, glossaries, or product content.</p>
              </div>
              <PasteTextTab onSuccess={handleSuccess} />
            </>
          )}

          {section === 'manual' && (
            <>
              <div className="ak-content-head">
                <h2>Manual Entries</h2>
                <p>Add Q&amp;A pairs or general knowledge text entries manually.</p>
              </div>
              <ManualEntryTab onSuccess={handleSuccess} />
            </>
          )}

          {section === 'tickets' && (
            <>
              <div className="ak-content-head">
                <h2>Knowledge Tickets</h2>
                <p>Review and resolve tickets submitted by teleoperators. Resolved tickets are added to the knowledge base.</p>
              </div>
              <TicketsTab tickets={tickets} loading={loadingTickets} onResolve={handleResolveTicket} />
            </>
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
