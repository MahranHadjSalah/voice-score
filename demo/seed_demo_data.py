"""
Seed realistic demo data into a running VoiceScore backend, using ONLY the
public HTTP API (the same endpoints the React app calls).

Usage (backend must be running on $VOICESCORE_API, default http://127.0.0.1:8010, against an EMPTY demo DB):
    backend/.venv/Scripts/python.exe demo/seed_demo_data.py <audio_dir>

All accounts below are demo/test accounts for this local demo database only.
"""
import sys
import time
from pathlib import Path

import httpx

import os

API = os.environ.get("VOICESCORE_API", "http://127.0.0.1:8010/api")
AUDIO_DIR = Path(sys.argv[1]) if len(sys.argv) > 1 else Path("demo/audio")

ADMIN = {"email": "admin@voicescoring.com", "password": "admin123"}      # seeded by backend bootstrap
MANAGER = {"email": "manager@voicescoring.com", "password": "manager123"}  # seeded by backend bootstrap
DEMO_PASSWORD = "Demo2026!"

TELEOPS = [
    dict(cin="TN10234", first_name="Sarah", last_name="Benali", email="sarah.benali@example.com",
         city="Tunis", state="Tunis", age=29, gender="female", job_title="Senior Support Agent",
         audio=["support_call_billing.wav", "support_call_router.wav"]),
    dict(cin="TN10567", first_name="James", last_name="Carter", email="james.carter@example.com",
         city="Sousse", state="Sousse", age=34, gender="male", job_title="Technical Support Agent",
         audio=["support_call_laptop.wav", "support_call_order.wav"]),
    dict(cin="TN10891", first_name="Emma", last_name="Laurent", email="emma.laurent@example.com",
         city="Sfax", state="Sfax", age=26, gender="female", job_title="Customer Care Agent",
         audio=["support_call_router.wav"]),
    dict(cin="TN11022", first_name="Lina", last_name="Haddad", email="lina.haddad@example.com",
         city="Ariana", state="Ariana", age=31, gender="female", job_title="Sales Advisor",
         audio=["support_call_upgrade.wav"]),
]

KB_ENTRIES = [
    ("My invoice is higher than usual this month",
     "Check the invoice line items for one-time charges such as installation or late fees. Agents can apply a courtesy credit of up to 20% on the next bill for first-time disputes."),
    ("My internet connection keeps dropping in the evening",
     "Restart the router (unplug for 30 seconds), then run a remote line test. If drops continue, schedule a technician visit and enable 48-hour line monitoring."),
    ("How do I reset my account password",
     "Use the 'Forgot password' link on the login page. A reset link valid for 30 minutes is emailed to the registered address. Agents can resend it from the CRM."),
    ("My order has not arrived yet",
     "Look up the order tracking number, confirm the carrier status, and give the customer a precise delivery window. If the parcel is lost, open a replacement order immediately."),
    ("I want to cancel my subscription",
     "Confirm the customer's identity, explain the 30-day notice period, offer a retention discount, and if they still want to cancel, process it and send a confirmation email."),
]


def must(r: httpx.Response, what: str):
    if r.status_code >= 400:
        print(f"  !! {what} failed: {r.status_code} {r.text[:300]}")
        return None
    return r.json() if r.content else {}


def main():
    c = httpx.Client(timeout=600)
    admin_tok = must(c.post(f"{API}/auth/admin/login", json=ADMIN), "admin login")["access_token"]
    ah = {"Authorization": f"Bearer {admin_tok}"}
    mgr_tok = must(c.post(f"{API}/auth/manager/login", json=MANAGER), "manager login")["access_token"]
    mh = {"Authorization": f"Bearer {mgr_tok}"}

    # 1) Téléopérateurs
    ids = {}
    for t in TELEOPS:
        body = {k: v for k, v in t.items() if k != "audio"} | {"password": DEMO_PASSWORD, "role": "teleoperateur"}
        res = must(c.post(f"{API}/admin/users", json=body, headers=ah), f"create {t['email']}")
        if res:
            ids[t["email"]] = res.get("id")
            print(f"created teleop {t['first_name']} {t['last_name']}")

    # 2) Knowledge base (Apex Services FAQ)
    must(c.post(f"{API}/admin/rag/manual", headers=ah, json={
        "title": "Apex Services - Customer Support FAQ",
        "knowledge_kind": "qa",
        "entries": [{"problem": p, "solution": s} for p, s in KB_ENTRIES],
    }), "kb manual")
    print("knowledge base seeded")

    # 3) Voice analyses (real Whisper + acoustic scoring via the API)
    tokens = {}
    for t in TELEOPS:
        tok = must(c.post(f"{API}/auth/teleoperateur/login",
                          json={"email": t["email"], "password": DEMO_PASSWORD}), "teleop login")
        if not tok:
            continue
        uh = {"Authorization": f"Bearer {tok['access_token']}"}
        tokens[t["email"]] = uh
        for fname in t["audio"]:
            t0 = time.time()
            with open(AUDIO_DIR / fname, "rb") as fh:
                res = must(c.post(f"{API}/user/upload", headers=uh,
                                  files={"file": (fname, fh, "audio/wav")}), f"upload {fname}")
            if res:
                score = res.get("overall_score") or (res.get("analysis") or {}).get("overall_score")
                print(f"analysed {fname} for {t['first_name']}: score={score} ({time.time()-t0:.1f}s)")

    # 4) AI agent chats + feedback from téléopérateurs
    chats = [
        ("sarah.benali@example.com", "A customer says their invoice is higher than usual, what should I do?", 5, "Clear and actionable answer."),
        ("james.carter@example.com", "Customer internet keeps dropping every evening", 4, "Helpful, would like more detail."),
        ("emma.laurent@example.com", "How can a customer reset their account password?", 5, None),
    ]
    for email, msg, rating, comment in chats:
        uh = tokens.get(email)
        if not uh:
            continue
        res = must(c.post(f"{API}/user/agent/chat", headers=uh, json={"message": msg, "history": []}), "agent chat")
        if res:
            print(f"agent reply for {email}: {str(res.get('response') or res.get('reply'))[:80]}...")
        fb = {"rating": rating}
        if comment:
            fb["comment"] = comment
        must(c.post(f"{API}/user/agent/feedback", headers=uh, json=fb), "feedback")

    # 5) Marketplace availability (manager)
    for email, rate, bio, specs in [
        ("sarah.benali@example.com", 18, "Bilingual senior agent specialised in billing and retention.", ["Billing", "Retention", "Customer care"]),
        ("emma.laurent@example.com", 15, "Friendly customer care agent with strong troubleshooting skills.", ["Internet", "Troubleshooting"]),
    ]:
        uid = ids.get(email)
        if uid:
            must(c.put(f"{API}/staff/marketplace/availability/{uid}", headers=mh, json={
                "is_available": True, "hourly_rate": rate, "currency": "EUR", "bio": bio,
                "specializations": specs, "languages": ["English", "French", "Arabic"],
            }), "availability")
    print("marketplace listings published")

    # 6) Client account + direct message to an agent
    cli = c.post(f"{API}/public/auth/register", json={
        "name": "Nadia Rahmouni", "email": "nadia.rahmouni@example.com", "password": DEMO_PASSWORD,
        "company": "Nordic Retail", "phone": "+216 20 000 000"})
    if cli.status_code >= 400:
        cli = c.post(f"{API}/public/auth/login", json={"email": "nadia.rahmouni@example.com", "password": DEMO_PASSWORD})
    cli_json = must(cli, "client auth")
    if cli_json:
        ch = {"Authorization": f"Bearer {cli_json.get('access_token') or cli_json.get('token')}"}
        sid = ids.get("sarah.benali@example.com")
        if sid:
            must(c.post(f"{API}/public/messages/{sid}", headers=ch, json={
                "content": "Hi Sarah, we need support coverage for our weekend customer line. Are you available next month?"}), "client DM")
        # 7) Tickets escalated from the public AI agent
        for title, problem in [
            ("Refund not received", "I returned my headset two weeks ago and still haven't received my refund."),
            ("Router replacement", "My router lights are all red and the device restarts every few minutes."),
        ]:
            must(c.post(f"{API}/public/agent/tickets", headers=ch, json={
                "title": title, "problem": problem, "history": [{"role": "user", "content": problem}]}), "ticket")
        print("client, message and tickets seeded")

    print("SEED DONE")


if __name__ == "__main__":
    main()
