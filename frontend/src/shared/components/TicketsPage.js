/**
 * TicketsPage.js — shared ticket management component.
 *
 * Props (staff mode — admin/manager):
 *   mode="staff"
 *   listFn       (params) => Promise
 *   assignFn     (id, engId) => Promise
 *   editFn       (id, body) => Promise
 *   deleteFn     (id) => Promise
 *   engineersFn  () => Promise
 *
 * Props (engineer/teleop mode):
 *   mode="engineer"
 *   listFn       (params) => Promise
 *   startFn      (id) => Promise
 *   solveFn      (id, body) => Promise
 *   escalateFn   (id, body) => Promise
 */
import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertTriangle, CheckCircle2, Clock, Edit3,
  RefreshCw, Save, Search, ShieldCheck, UserCheck, X,
} from 'lucide-react';

const STATUS_META = {
  open:        { label: 'Open',        color: '#3b82f6', bg: '#eff6ff',   border: '#bfdbfe' },
  assigned:    { label: 'Assigned',    color: '#8b5cf6', bg: '#f5f3ff',   border: '#ddd6fe' },
  in_progress: { label: 'In Progress', color: '#f59e0b', bg: '#fffbeb',   border: '#fde68a' },
  solved:      { label: 'Solved',      color: '#10b981', bg: '#ecfdf5',   border: '#a7f3d0' },
  escalated:   { label: 'Escalated',   color: '#ef4444', bg: '#fef2f2',   border: '#fecaca' },
  closed:      { label: 'Closed',      color: '#6b7280', bg: '#f9fafb',   border: '#e5e7eb' },
};

const PRIORITY_META = {
  low:    { label: 'Low',    color: '#10b981', bg: '#ecfdf5', border: '#a7f3d0' },
  medium: { label: 'Medium', color: '#f59e0b', bg: '#fffbeb', border: '#fde68a' },
  high:   { label: 'High',   color: '#ef4444', bg: '#fef2f2', border: '#fecaca' },
};

function StatusBadge({ status }) {
  const m = STATUS_META[status] || { label: status, color: '#6b7280', bg: '#f9fafb', border: '#e5e7eb' };
  return (
    <span style={{
      display: 'inline-block', padding: '3px 12px', borderRadius: 999,
      fontSize: 11, fontWeight: 800, color: m.color, background: m.bg,
      border: `1px solid ${m.border}`,
    }}>
      {m.label}
    </span>
  );
}

function PriorityBadge({ priority }) {
  const m = PRIORITY_META[priority] || { label: priority, color: '#6b7280', bg: '#f9fafb', border: '#e5e7eb' };
  return (
    <span style={{
      display: 'inline-flex', alignItems: 'center', gap: 5,
      padding: '3px 10px', borderRadius: 999,
      fontSize: 11, fontWeight: 800, color: m.color, background: m.bg,
      border: `1px solid ${m.border}`,
    }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: m.color }} />
      {m.label}
    </span>
  );
}

function PriorityDot({ priority }) {
  const m = PRIORITY_META[priority] || { color: '#6b7280' };
  return (
    <span style={{
      display: 'inline-block', width: 8, height: 8, borderRadius: '50%',
      background: m.color, flexShrink: 0,
    }} title={priority} />
  );
}

// ── Ticket detail panel ───────────────────────────────────────────────────────

function TicketDetail({
  ticket, mode, onAssign, onEdit, onSolve, onEscalate, onStart,
  onAssignManager, engineers, managers, onClose,
}) {
  const [solveText, setSolveText]   = useState(ticket.resolution_solution || '');
  const [solveNotes, setSolveNotes] = useState('');
  const [escReason, setEscReason]   = useState('');
  const [selectedEng, setSelectedEng] = useState(ticket.assigned_engineer?.id || '');
  const [selectedMgr, setSelectedMgr] = useState(ticket.assigned_manager?.id || '');
  const [editMode, setEditMode]     = useState(false);
  const [editBody, setEditBody]     = useState({
    title: ticket.title, problem: ticket.problem,
    priority: ticket.priority, status: ticket.status,
    resolution_solution: ticket.resolution_solution || '',
    resolution_notes: ticket.resolution_notes || '',
  });
  const [busy, setBusy] = useState(false);

  const run = async (fn) => {
    setBusy(true);
    try { await fn(); } catch (e) { alert(e?.response?.data?.detail || 'Error'); }
    finally { setBusy(false); }
  };

  return (
    <div className="ticket-detail">
      {/* Header */}
      <div className="ticket-detail-head">
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
            <PriorityBadge priority={ticket.priority} />
            <StatusBadge status={ticket.status} />
          </div>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 850, lineHeight: 1.3 }}>{ticket.title}</h3>
          <p className="text-muted" style={{ margin: '5px 0 0', fontSize: '0.78rem' }}>
            Created {ticket.created_at ? new Date(ticket.created_at).toLocaleString() : '—'}
          </p>
        </div>
        <button className="btn-icon" onClick={onClose}><X size={16} /></button>
      </div>

      {/* Client requester */}
      {ticket.client_requester && (
        <div className="ticket-section" style={{ background: '#eff6ff', borderColor: '#bfdbfe' }}>
          <div className="ticket-label" style={{ color: '#3b82f6' }}>Client Requester</div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              background: 'linear-gradient(135deg, #2563eb, #3b82f6)', color: '#fff',
              width: 36, height: 36, borderRadius: 12,
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 13, fontWeight: 800, flexShrink: 0,
            }}>
              {ticket.client_requester.name?.[0] || 'C'}
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{ticket.client_requester.name}</div>
              <div className="text-muted" style={{ fontSize: '0.76rem' }}>
                {ticket.client_requester.email} {ticket.client_requester.company && `· ${ticket.client_requester.company}`}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Problem */}
      <div className="ticket-section">
        <div className="ticket-label">Problem</div>
        <p style={{ margin: 0, lineHeight: 1.6, fontSize: '0.88rem' }}>{ticket.problem}</p>
        {ticket.details && <p className="text-muted" style={{ margin: '4px 0 0', fontSize: '0.8rem' }}>{ticket.details}</p>}
      </div>

      {/* Engineer notes */}
      {ticket.engineer_notes && (
        <div className="ticket-section" style={{ background: '#faf5ff', borderColor: '#e9d5ff' }}>
          <div className="ticket-label" style={{ color: '#8b5cf6' }}>Engineer Notes</div>
          <p className="text-muted" style={{ margin: 0, fontSize: '0.86rem' }}>{ticket.engineer_notes}</p>
        </div>
      )}

      {/* Resolution */}
      {ticket.resolution_solution && !editMode && (
        <div className="ticket-section" style={{ background: '#ecfdf5', borderColor: '#a7f3d0' }}>
          <div className="ticket-label" style={{ color: '#059669' }}>Solution</div>
          <p style={{ margin: 0, fontSize: '0.88rem', lineHeight: 1.6 }}>{ticket.resolution_solution}</p>
        </div>
      )}

      {/* ── Staff actions ── */}
      {mode === 'staff' && (
        <>
          {/* Manager assignment */}
          {(ticket.assigned_manager || (managers && managers.length > 0)) && (
            <div className="ticket-section" style={{ background: '#eef2ff', borderColor: '#c7d2fe' }}>
              <div className="ticket-label" style={{ color: '#4f46e5' }}>
                <ShieldCheck size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
                Assigned Manager
              </div>
              {ticket.assigned_manager ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <div style={{
                    background: 'linear-gradient(135deg, #4f46e5, #6366f1)', color: '#fff',
                    width: 32, height: 32, borderRadius: 10,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 12, fontWeight: 800, flexShrink: 0,
                  }}>
                    {ticket.assigned_manager.first_name?.[0] || 'M'}
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                      {ticket.assigned_manager.first_name} {ticket.assigned_manager.last_name}
                    </div>
                    <div className="text-muted" style={{ fontSize: '0.74rem' }}>
                      {ticket.assigned_manager.email}
                      {ticket.assigned_manager.job_title ? ` · ${ticket.assigned_manager.job_title}` : ''}
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-muted" style={{ margin: '0 0 8px', fontSize: '0.78rem' }}>
                  No manager assigned yet.
                </p>
              )}
              {onAssignManager && managers && managers.length > 0 && ticket.status !== 'closed' && (
                <div style={{ display: 'flex', gap: 8 }}>
                  <select
                    className="form-input"
                    value={selectedMgr}
                    onChange={e => setSelectedMgr(e.target.value)}
                    style={{ flex: 1 }}
                  >
                    <option value="">— Reassign to —</option>
                    {managers.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.first_name} {m.last_name}{m.is_self ? ' (me)' : ''}
                        {m.role === 'admin' ? ' · admin' : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    className="btn btn-primary btn-sm"
                    disabled={!selectedMgr || selectedMgr === ticket.assigned_manager?.id || busy}
                    onClick={() => run(() => onAssignManager(ticket.id, selectedMgr))}
                  >
                    <ShieldCheck size={14} /> Reassign
                  </button>
                </div>
              )}
            </div>
          )}

          {engineers && engineers.length > 0 && ticket.status !== 'closed' && (
            <div className="ticket-section">
              <div className="ticket-label">Assign Engineer</div>
              <div style={{ display: 'flex', gap: 8 }}>
                <select className="form-input" value={selectedEng} onChange={e => setSelectedEng(e.target.value)} style={{ flex: 1 }}>
                  <option value="">— Select —</option>
                  {engineers.map(e => (
                    <option key={e.id} value={e.id}>{e.first_name} {e.last_name}</option>
                  ))}
                </select>
                <button className="btn btn-primary btn-sm" disabled={!selectedEng || busy}
                  onClick={() => run(() => onAssign(ticket.id, selectedEng))}>
                  <UserCheck size={14} /> Assign
                </button>
              </div>
            </div>
          )}

          {!editMode ? (
            <button className="btn btn-ghost btn-sm" onClick={() => setEditMode(true)}
              style={{ width: '100%', justifyContent: 'center' }}>
              <Edit3 size={14} /> Edit ticket
            </button>
          ) : (
            <div className="ticket-section">
              <div className="ticket-label">Edit Ticket</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <input className="form-input" value={editBody.title}
                  onChange={e => setEditBody(b => ({ ...b, title: e.target.value }))} placeholder="Title" />
                <textarea className="form-input" rows={3} value={editBody.problem}
                  onChange={e => setEditBody(b => ({ ...b, problem: e.target.value }))} placeholder="Problem description" />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <select className="form-input" value={editBody.priority}
                    onChange={e => setEditBody(b => ({ ...b, priority: e.target.value }))}>
                    {['low','medium','high'].map(p => <option key={p} value={p}>{p}</option>)}
                  </select>
                  <select className="form-input" value={editBody.status}
                    onChange={e => setEditBody(b => ({ ...b, status: e.target.value }))}>
                    {Object.keys(STATUS_META).map(s => <option key={s} value={s}>{s}</option>)}
                  </select>
                </div>
                <textarea className="form-input" rows={2} value={editBody.resolution_solution}
                  onChange={e => setEditBody(b => ({ ...b, resolution_solution: e.target.value }))}
                  placeholder="Write solution..." />
                <div style={{ display: 'flex', gap: 8, marginTop: 2 }}>
                  <button className="btn btn-primary btn-sm" disabled={busy} style={{ flex: 1 }}
                    onClick={() => run(async () => { await onEdit(ticket.id, editBody); setEditMode(false); })}>
                    <Save size={14} /> Save changes
                  </button>
                  <button className="btn btn-ghost btn-sm" onClick={() => setEditMode(false)}>Cancel</button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* ── Engineer actions ── */}
      {mode === 'engineer' && (
        <>
          {ticket.status === 'assigned' && (
            <button className="btn btn-primary btn-sm" style={{ width: '100%', justifyContent: 'center' }}
              disabled={busy} onClick={() => run(() => onStart(ticket.id))}>
              <Clock size={14} /> Start working
            </button>
          )}

          {['assigned', 'in_progress'].includes(ticket.status) && (
            <>
              <div className="ticket-section">
                <div className="ticket-label">Submit Solution</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <textarea className="form-input" rows={3} value={solveText}
                    onChange={e => setSolveText(e.target.value)} placeholder="Describe your solution..." />
                  <input className="form-input" value={solveNotes}
                    onChange={e => setSolveNotes(e.target.value)} placeholder="Optional notes" />
                  <button className="btn btn-primary btn-sm" disabled={!solveText.trim() || busy}
                    onClick={() => run(() => onSolve(ticket.id, { solution: solveText, notes: solveNotes }))}>
                    <CheckCircle2 size={14} /> Mark as solved
                  </button>
                </div>
              </div>

              <div className="ticket-section" style={{ background: '#fef2f2', borderColor: '#fecaca' }}>
                <div className="ticket-label" style={{ color: '#dc2626' }}>Escalate</div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <input className="form-input" value={escReason}
                    onChange={e => setEscReason(e.target.value)} placeholder="Reason for escalation..." />
                  <button className="btn btn-sm" disabled={!escReason.trim() || busy}
                    style={{ background: '#fef2f2', color: '#ef4444', border: '1px solid #fecaca' }}
                    onClick={() => run(() => onEscalate(ticket.id, { reason: escReason }))}>
                    <AlertTriangle size={14} /> Escalate
                  </button>
                </div>
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

// ── Main exported component ───────────────────────────────────────────────────

export default function TicketsPage({
  mode = 'staff',
  listFn, assignFn, editFn, deleteFn, engineersFn,
  managersFn, assignManagerFn,
  startFn, solveFn, escalateFn,
}) {
  const [tickets, setTickets]     = useState([]);
  const [engineers, setEngineers] = useState([]);
  const [managers, setManagers]   = useState([]);
  const [loading, setLoading]     = useState(true);
  const [selected, setSelected]   = useState(null);
  const [search, setSearch]       = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  const [filterPriority, setFilterPriority] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (filterStatus)   params.status   = filterStatus;
      if (filterPriority) params.priority = filterPriority;
      if (search)         params.search   = search;
      const res = await listFn(params);
      setTickets(res.data);
      if (selected) {
        const updated = res.data.find(t => t.id === selected.id);
        if (updated) setSelected(updated);
      }
    } catch { }
    finally { setLoading(false); }
  }, [listFn, filterStatus, filterPriority, search, selected]);

  useEffect(() => { load(); }, [filterStatus, filterPriority]);

  useEffect(() => {
    if (mode === 'staff' && engineersFn) {
      engineersFn().then(r => setEngineers(r.data)).catch(() => {});
    }
  }, [mode, engineersFn]);

  useEffect(() => {
    if (mode === 'staff' && managersFn) {
      managersFn().then(r => setManagers(r.data)).catch(() => {});
    }
  }, [mode, managersFn]);

  const handleAssignManager = async (id, managerId) => {
    await assignManagerFn(id, managerId);
    await load();
  };

  const handleAssign = async (id, engId) => {
    await assignFn(id, engId);
    await load();
    setSelected(prev => prev?.id === id ? { ...prev, status: 'assigned' } : prev);
  };

  const handleEdit = async (id, body) => {
    await editFn(id, body);
    await load();
  };

  const handleSolve = async (id, body) => {
    await solveFn(id, body);
    setSelected(null);
    await load();
  };

  const handleEscalate = async (id, body) => {
    await escalateFn(id, body);
    setSelected(null);
    await load();
  };

  const handleStart = async (id) => {
    await startFn(id);
    await load();
  };

  const counts = Object.fromEntries(
    Object.keys(STATUS_META).map(s => [s, tickets.filter(t => t.status === s).length])
  );

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {mode === 'staff' ? 'Ticket Management' : 'My Assigned Tickets'}
          </h1>
          <p className="page-subtitle">{tickets.length} ticket{tickets.length !== 1 ? 's' : ''}</p>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={load}>
          <RefreshCw size={15} /> Refresh
        </button>
      </div>

      {/* Status filter pills */}
      <div className="tk-filter-strip">
        {Object.entries(STATUS_META).map(([s, m]) => (
          <button key={s}
            className={`tk-status-pill ${filterStatus === s ? 'active' : ''}`}
            onClick={() => setFilterStatus(filterStatus === s ? '' : s)}
            style={{
              '--pill-color': m.color,
              '--pill-bg': m.bg,
              '--pill-border': m.border,
            }}>
            {m.label} ({counts[s] || 0})
          </button>
        ))}
      </div>

      {/* Search + priority filter */}
      <div className="tk-search-bar">
        <div className="tk-search-input-wrap">
          <Search size={15} className="tk-search-icon" />
          <input className="form-input" style={{ paddingLeft: 36 }}
            placeholder="Search tickets…" value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && load()} />
        </div>
        <select className="form-input" style={{ width: 160, flexShrink: 0 }} value={filterPriority}
          onChange={e => setFilterPriority(e.target.value)}>
          <option value="">All priorities</option>
          {['low','medium','high'].map(p => <option key={p} value={p}>{p}</option>)}
        </select>
      </div>

      <div className="tk-layout" style={{ gridTemplateColumns: selected ? '1fr 420px' : '1fr' }}>
        {/* Ticket list */}
        <div className="card" style={{ padding: 0, overflow: 'hidden' }}>
          {loading && (
            <div className="empty-state" style={{ minHeight: 120 }}>
              <RefreshCw size={20} className="spin-anim" style={{ opacity: 0.4 }} />
            </div>
          )}
          {!loading && !tickets.length && (
            <div className="empty-state" style={{ padding: 48 }}>
              <CheckCircle2 size={32} style={{ opacity: 0.15 }} />
              <p style={{ marginTop: 8 }}>No tickets found</p>
            </div>
          )}
          {tickets.map(t => (
            <div key={t.id}
              className={`ticket-row ${selected?.id === t.id ? 'selected' : ''}`}
              onClick={() => setSelected(selected?.id === t.id ? null : t)}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 }}>
                <PriorityDot priority={t.priority} />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="tk-row-title">{t.title}</div>
                  <div className="tk-row-problem text-muted">{t.problem?.slice(0, 80)}</div>
                </div>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
                <StatusBadge status={t.status} />
                <span className="text-muted" style={{ fontSize: 11 }}>
                  {t.updated_at ? new Date(t.updated_at).toLocaleDateString() : '—'}
                </span>
              </div>
            </div>
          ))}
        </div>

        {/* Detail panel */}
        {selected && (
          <div className="card tk-detail-card">
            <TicketDetail
              ticket={selected}
              mode={mode}
              engineers={engineers}
              managers={managers}
              onAssign={handleAssign}
              onAssignManager={assignManagerFn ? handleAssignManager : null}
              onEdit={handleEdit}
              onSolve={handleSolve}
              onEscalate={handleEscalate}
              onStart={handleStart}
              onClose={() => setSelected(null)}
            />
          </div>
        )}
      </div>
    </div>
  );
}
