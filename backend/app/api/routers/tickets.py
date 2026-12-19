"""
tickets.py — Ticket assignment & resolution system.

Ticket lifecycle:
  open → assigned (manager assigns engineer) → in_progress (engineer starts)
       → solved (engineer submits solution)   → closed (manager confirms)
       → escalated (engineer can't solve)     → closed / reassigned

Staff endpoints  (/api/staff/tickets/…):
  GET    /                          — list all tickets with filters
  POST   /{id}/assign               — assign to a téléopérateur engineer
  PUT    /{id}                      — manager edits title/problem/priority/solution/status
  DELETE /{id}                      — manager deletes ticket

Téléopérateur endpoints (/api/user/tickets/…):
  GET    /                          — list own assigned tickets
  PUT    /{id}/start                — mark in_progress
  PUT    /{id}/solve                — submit solution → status=solved
  PUT    /{id}/escalate             — escalate with notes → status=escalated
"""
from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import desc, select, or_
from sqlalchemy.ext.asyncio import AsyncSession

from auth import get_current_staff, get_current_user
from database import Admin, ClientProfile, KnowledgeTicket, User, get_db
from app.services.rag import add_qa_to_knowledge_base

staff_ticket_router = APIRouter(prefix="/api/staff/tickets", tags=["tickets-staff"])
user_ticket_router  = APIRouter(prefix="/api/user/tickets",  tags=["tickets-user"])


# ─── schemas ──────────────────────────────────────────────────────────────────

class TicketAssignRequest(BaseModel):
    engineer_id: uuid.UUID

class TicketAssignManagerRequest(BaseModel):
    manager_id: uuid.UUID

class TicketEditRequest(BaseModel):
    title:               Optional[str]  = None
    problem:             Optional[str]  = None
    priority:            Optional[str]  = None
    status:              Optional[str]  = None
    resolution_solution: Optional[str]  = None
    resolution_notes:    Optional[str]  = None
    engineer_id:         Optional[uuid.UUID] = None

class SolveRequest(BaseModel):
    solution: str
    notes:    Optional[str] = None

class EscalateRequest(BaseModel):
    reason: str


# ─── serializer ───────────────────────────────────────────────────────────────

def _ticket_dict(
    t: KnowledgeTicket,
    engineer: Optional[User] = None,
    client: Optional[ClientProfile] = None,
    manager: Optional[Admin] = None,
) -> dict:
    return {
        "id":                   str(t.id),
        "title":                t.title,
        "problem":              t.problem,
        "details":              t.details,
        "status":               t.status,
        "priority":             t.priority,
        "resolution_solution":  t.resolution_solution,
        "resolution_notes":     t.resolution_notes,
        "engineer_notes":       t.engineer_notes,
        "assigned_engineer":    {
            "id":         str(engineer.id),
            "first_name": engineer.first_name,
            "last_name":  engineer.last_name,
            "email":      engineer.email,
            "job_title":  engineer.job_title,
        } if engineer else None,
        "assigned_manager":     {
            "id":         str(manager.id),
            "first_name": manager.first_name,
            "last_name":  manager.last_name,
            "email":      manager.email,
            "job_title":  manager.job_title,
        } if manager else None,
        "client_requester": {
            "id":    str(client.id),
            "name":  client.name,
            "email": client.email,
            "company": client.company,
        } if client else None,
        "created_at":    t.created_at.isoformat() if t.created_at else None,
        "updated_at":    t.updated_at.isoformat() if t.updated_at else None,
        "resolved_at":   t.resolved_at.isoformat() if t.resolved_at else None,
        "escalated_at":  t.escalated_at.isoformat() if t.escalated_at else None,
    }


def _utc():
    return datetime.now(timezone.utc)


# ─── Staff: list & manage ─────────────────────────────────────────────────────

@staff_ticket_router.get("")
async def list_tickets(
    status:       Optional[str]       = Query(None),
    priority:     Optional[str]       = Query(None),
    engineer_id:  Optional[str]       = Query(None),
    search:       Optional[str]       = Query(None),
    limit:        int                 = Query(50, ge=1, le=200),
    offset:       int                 = Query(0, ge=0),
    db:           AsyncSession        = Depends(get_db),
    staff:        Admin               = Depends(get_current_staff),
):
    stmt = select(KnowledgeTicket).order_by(desc(KnowledgeTicket.updated_at))

    if status:
        stmt = stmt.where(KnowledgeTicket.status == status)
    if priority:
        stmt = stmt.where(KnowledgeTicket.priority == priority)
    if engineer_id:
        stmt = stmt.where(KnowledgeTicket.assigned_engineer_id == uuid.UUID(engineer_id))
    if search:
        like = f"%{search}%"
        stmt = stmt.where(or_(
            KnowledgeTicket.title.ilike(like),
            KnowledgeTicket.problem.ilike(like),
        ))

    stmt = stmt.limit(limit).offset(offset)
    result = await db.execute(stmt)
    tickets = result.scalars().all()

    # Fetch engineers in bulk
    eng_ids = {t.assigned_engineer_id for t in tickets if t.assigned_engineer_id}
    engineer_map: dict = {}
    if eng_ids:
        eng_result = await db.execute(select(User).where(User.id.in_(eng_ids)))
        engineer_map = {u.id: u for u in eng_result.scalars().all()}

    # Fetch clients in bulk
    client_ids = {t.client_id for t in tickets if t.client_id}
    client_map: dict = {}
    if client_ids:
        client_result = await db.execute(select(ClientProfile).where(ClientProfile.id.in_(client_ids)))
        client_map = {c.id: c for c in client_result.scalars().all()}

    # Fetch managers in bulk
    mgr_ids = {t.manager_id for t in tickets if t.manager_id}
    manager_map: dict = {}
    if mgr_ids:
        mgr_result = await db.execute(select(Admin).where(Admin.id.in_(mgr_ids)))
        manager_map = {m.id: m for m in mgr_result.scalars().all()}

    return [
        _ticket_dict(
            t,
            engineer_map.get(t.assigned_engineer_id),
            client_map.get(t.client_id),
            manager_map.get(t.manager_id),
        )
        for t in tickets
    ]


@staff_ticket_router.post("/{ticket_id}/assign")
async def assign_ticket(
    ticket_id: uuid.UUID,
    body:      TicketAssignRequest,
    db:        AsyncSession = Depends(get_db),
    staff:     Admin        = Depends(get_current_staff),
):
    ticket = await db.scalar(select(KnowledgeTicket).where(KnowledgeTicket.id == ticket_id))
    if not ticket:
        raise HTTPException(404, "Ticket not found")

    engineer = await db.scalar(
        select(User).where(User.id == body.engineer_id, User.role == "teleoperateur")
    )
    if not engineer:
        raise HTTPException(404, "Téléopérateur not found")

    ticket.assigned_engineer_id = body.engineer_id
    ticket.manager_id = staff.id
    # Only advance status if currently open/escalated
    if ticket.status in ("open", "escalated"):
        ticket.status = "assigned"

    await db.commit()
    await db.refresh(ticket)
    manager = await db.scalar(select(Admin).where(Admin.id == ticket.manager_id)) if ticket.manager_id else None
    return _ticket_dict(ticket, engineer, manager=manager)


@staff_ticket_router.post("/{ticket_id}/assign-manager")
async def assign_ticket_manager(
    ticket_id: uuid.UUID,
    body:      TicketAssignManagerRequest,
    db:        AsyncSession = Depends(get_db),
    staff:     Admin        = Depends(get_current_staff),
):
    ticket = await db.scalar(select(KnowledgeTicket).where(KnowledgeTicket.id == ticket_id))
    if not ticket:
        raise HTTPException(404, "Ticket not found")

    manager = await db.scalar(
        select(Admin).where(Admin.id == body.manager_id, Admin.role.in_(["manager", "admin"]))
    )
    if not manager:
        raise HTTPException(404, "Manager not found")

    ticket.manager_id = manager.id
    await db.commit()
    await db.refresh(ticket)

    engineer = None
    if ticket.assigned_engineer_id:
        engineer = await db.scalar(select(User).where(User.id == ticket.assigned_engineer_id))
    return _ticket_dict(ticket, engineer, manager=manager)


@staff_ticket_router.put("/{ticket_id}")
async def edit_ticket(
    ticket_id: uuid.UUID,
    body:      TicketEditRequest,
    db:        AsyncSession = Depends(get_db),
    staff:     Admin        = Depends(get_current_staff),
):
    ticket = await db.scalar(select(KnowledgeTicket).where(KnowledgeTicket.id == ticket_id))
    if not ticket:
        raise HTTPException(404, "Ticket not found")

    if body.title               is not None: ticket.title               = body.title
    if body.problem             is not None: ticket.problem             = body.problem
    if body.priority            is not None: ticket.priority            = body.priority
    if body.status              is not None: ticket.status              = body.status
    if body.resolution_solution is not None: ticket.resolution_solution = body.resolution_solution
    if body.resolution_notes    is not None: ticket.resolution_notes    = body.resolution_notes
    if body.engineer_id         is not None: ticket.assigned_engineer_id = body.engineer_id

    # Auto-set resolved_at when closing or marking solved
    if body.status in ("closed", "solved") and not ticket.resolved_at:
        ticket.resolved_at = _utc()

    # When a manager writes a solution and marks the ticket solved/closed,
    # feed it into the agent's knowledge base so future similar questions get
    # the manager's answer instead of "open another ticket".
    resolved_now = (
        body.status in ("solved", "closed")
        and (ticket.resolution_solution or "").strip()
        and not ticket.knowledge_document_id
    )
    if resolved_now:
        ticket.manager_id = staff.id
        try:
            doc = await add_qa_to_knowledge_base(
                db,
                problem=ticket.problem or ticket.title,
                solution=ticket.resolution_solution,
                title=ticket.title or (ticket.problem or "")[:120],
                admin_id=staff.id,
                source_type="ticket",
            )
            ticket.knowledge_document_id = doc.id
        except Exception as exc:
            print(f"[Tickets] Failed to add ticket solution to KB: {exc}")

    await db.commit()
    await db.refresh(ticket)

    engineer = None
    if ticket.assigned_engineer_id:
        engineer = await db.scalar(select(User).where(User.id == ticket.assigned_engineer_id))
    manager = await db.scalar(select(Admin).where(Admin.id == ticket.manager_id)) if ticket.manager_id else None
    return _ticket_dict(ticket, engineer, manager=manager)


@staff_ticket_router.delete("/{ticket_id}")
async def delete_ticket(
    ticket_id: uuid.UUID,
    db:        AsyncSession = Depends(get_db),
    staff:     Admin        = Depends(get_current_staff),
):
    ticket = await db.scalar(select(KnowledgeTicket).where(KnowledgeTicket.id == ticket_id))
    if not ticket:
        raise HTTPException(404, "Ticket not found")
    await db.delete(ticket)
    await db.commit()
    return {"ok": True}


# ─── Staff: list available téléopérateurs for assignment ─────────────────────

@staff_ticket_router.get("/engineers")
async def list_engineers(
    db:    AsyncSession = Depends(get_db),
    staff: Admin        = Depends(get_current_staff),
):
    result = await db.execute(
        select(User).where(User.role == "teleoperateur").order_by(User.last_name)
    )
    users = result.scalars().all()
    return [
        {
            "id":         str(u.id),
            "first_name": u.first_name,
            "last_name":  u.last_name,
            "email":      u.email,
            "job_title":  u.job_title,
        }
        for u in users
    ]


@staff_ticket_router.get("/managers")
async def list_assignable_managers(
    db:    AsyncSession = Depends(get_db),
    staff: Admin        = Depends(get_current_staff),
):
    """List managers (and admins) a ticket can be reassigned to."""
    result = await db.execute(
        select(Admin)
        .where(Admin.role.in_(["manager", "admin"]))
        .order_by(Admin.last_name, Admin.first_name)
    )
    managers = result.scalars().all()
    return [
        {
            "id":         str(m.id),
            "first_name": m.first_name,
            "last_name":  m.last_name,
            "email":      m.email,
            "job_title":  m.job_title,
            "role":       m.role,
            "is_self":    m.id == staff.id,
        }
        for m in managers
    ]


# ─── Téléopérateur: own tickets ───────────────────────────────────────────────

@user_ticket_router.get("")
async def my_tickets(
    status: Optional[str] = Query(None),
    limit:  int           = Query(50, ge=1, le=100),
    offset: int           = Query(0, ge=0),
    db:     AsyncSession  = Depends(get_db),
    user:   User          = Depends(get_current_user),
):
    stmt = (
        select(KnowledgeTicket)
        .where(or_(
            KnowledgeTicket.assigned_engineer_id == user.id,
            KnowledgeTicket.user_id == user.id,
        ))
        .order_by(desc(KnowledgeTicket.updated_at))
    )
    if status:
        stmt = stmt.where(KnowledgeTicket.status == status)
    stmt = stmt.limit(limit).offset(offset)
    result = await db.execute(stmt)
    return [_ticket_dict(t, user) for t in result.scalars().all()]


@user_ticket_router.put("/{ticket_id}/start")
async def start_ticket(
    ticket_id: uuid.UUID,
    db:        AsyncSession = Depends(get_db),
    user:      User         = Depends(get_current_user),
):
    ticket = await _get_own_ticket(ticket_id, user.id, db)
    if ticket.status not in ("assigned", "open"):
        raise HTTPException(400, f"Cannot start ticket with status '{ticket.status}'")
    ticket.status = "in_progress"
    await db.commit()
    await db.refresh(ticket)
    return _ticket_dict(ticket, user)


@user_ticket_router.put("/{ticket_id}/solve")
async def solve_ticket(
    ticket_id: uuid.UUID,
    body:      SolveRequest,
    db:        AsyncSession = Depends(get_db),
    user:      User         = Depends(get_current_user),
):
    ticket = await _get_own_ticket(ticket_id, user.id, db)
    ticket.resolution_solution = body.solution
    if body.notes:
        ticket.engineer_notes = body.notes
    ticket.status      = "solved"
    ticket.resolved_at = _utc()

    if (ticket.resolution_solution or "").strip() and not ticket.knowledge_document_id:
        try:
            doc = await add_qa_to_knowledge_base(
                db,
                problem=ticket.problem or ticket.title,
                solution=ticket.resolution_solution,
                title=ticket.title or (ticket.problem or "")[:120],
                admin_id=None,
                source_type="ticket",
            )
            ticket.knowledge_document_id = doc.id
        except Exception as exc:
            print(f"[Tickets] Failed to add engineer solution to KB: {exc}")

    await db.commit()
    await db.refresh(ticket)
    return _ticket_dict(ticket, user)


@user_ticket_router.put("/{ticket_id}/escalate")
async def escalate_ticket(
    ticket_id: uuid.UUID,
    body:      EscalateRequest,
    db:        AsyncSession = Depends(get_db),
    user:      User         = Depends(get_current_user),
):
    ticket = await _get_own_ticket(ticket_id, user.id, db)
    ticket.engineer_notes = body.reason
    ticket.status         = "escalated"
    ticket.escalated_at   = _utc()
    await db.commit()
    await db.refresh(ticket)
    return _ticket_dict(ticket, user)


# ─── helpers ──────────────────────────────────────────────────────────────────

async def _get_own_ticket(ticket_id: uuid.UUID, user_id, db: AsyncSession) -> KnowledgeTicket:
    ticket = await db.scalar(
        select(KnowledgeTicket).where(
            KnowledgeTicket.id == ticket_id,
            KnowledgeTicket.assigned_engineer_id == user_id,
        )
    )
    if not ticket:
        raise HTTPException(404, "Ticket not found or not assigned to you")
    return ticket
