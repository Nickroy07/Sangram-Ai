"""Synthetic users and test-only adapters. No outgoing network."""
from datetime import timedelta
from hashlib import sha256
import hmac
import json
import secrets
import time

from fastapi import FastAPI, HTTPException
import httpx
import pytest

from app.api.deps import get_current_principal, get_db_session
from app.core.config import get_settings
from app.db.auth_models import UserSession
from app.main import create_app
from app.proposals.entities import User, Subscription
from app.schemas.auth import CurrentPrincipal
from app.services.common import utcnow
from app.services.desktop_access import Grant, Limits, PLAN_ID, TestBudget as Budget
from app.services.desktop_sandbox import Offer, SandboxBilling, test_checkout_router as sandbox_router

SITE = "https://sangramai.tech"


async def test_desktop_routes_off_by_default(async_client):
    assert (await async_client.post("/api/desktop/pair", json={})).status_code == 404
    assert (await async_client.post("/sandbox/checkout", json={})).status_code == 404


@pytest.mark.parametrize("end", ["logout", "revoke", "active"])
async def test_approval_replay_account_ownership_and_hold(db_factory, monkeypatch, end):
    config = get_settings()
    monkeypatch.setattr(config, "DESKTOP_PAIRING_ENABLED", True)
    monkeypatch.setattr(config, "FRONTEND_URL", SITE)
    monkeypatch.setattr(config, "DESKTOP_PERIOD_QUOTA", 7)
    app = create_app()

    async def db():
        async with db_factory() as session:
            yield session

    async with db_factory.begin() as store:
        store.add(User(id="qa", email="fixture@example.com", password_hash="-", is_verified=True))
        await store.flush()
        store.add(UserSession(id="web", user_id="qa", refresh_token_hash="x"*64,
                              expires_at=utcnow()+timedelta(hours=1)))
        if end == "active":
            store.add(Subscription(id="sub", user_id="qa", plan_id=PLAN_ID, status="active", interval="monthly",
                                   current_period_start=utcnow()-timedelta(days=2),
                                   current_period_end=utcnow()+timedelta(days=2)))

    app.dependency_overrides[get_db_session] = db
    app.dependency_overrides[get_current_principal] = lambda: CurrentPrincipal(
        user_id="qa", email="fixture@example.com", session_id="web", is_verified=True)
    path = "/api/desktop/"
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=app), base_url=SITE) as c:
        verifier = secrets.token_hex(32)
        body = {"challenge": sha256(verifier.encode()).hexdigest()}
        resp = await c.post(path+"pair", json=body)
        assert resp.status_code == 200
        assert "no-store" in resp.headers["cache-control"]
        pair = resp.json()
        auth = {"id":pair["id"], "verifier":verifier}
        assert (await c.post(path+"exchange", json=auth)).status_code == 409
        assert (await c.post(path+"approve", json=pair)).status_code == 403
        c.headers["Origin"] = SITE
        assert (await c.post(path+"approve", json=pair | {"code":"DEADBEEF" if pair["code"]!="DEADBEEF" else "BEEFFACE"})).status_code == 403
        assert (await c.post(path+"approve", json=pair)).status_code == 200
        assert (await c.post(path+"approve", json=pair)).status_code == 403
        assert (await c.post(path+"exchange", json=auth | {"verifier":"1"*64})).status_code == 401
        token = (await c.post(path+"exchange", json=auth)).json()["token"]
        assert (await c.post(path+"exchange", json=auth)).status_code == 401
        assert (await c.get(path+"account")).status_code == 401
        c.headers["Authorization"] = "Bearer "+token
        info = (await c.get(path+"account")).json()
        assert info["email"] == "fixture@example.com"
        assert info["plan"]["status"] == ("active" if end == "active" else "inactive")
        assert info["plan"]["used"] is None
        assert info["plan"]["generation"] is False and info["plan"]["checkout"] is False
        for route in ["generate","checkout"]:
            assert (await c.post(path+route, json={"paid":True})).status_code == 403
        if end == "logout":
            assert (await c.post(path+"logout",json={})).status_code == 200
        else:
            async with db_factory.begin() as session:
                web = await session.get(UserSession,"web")
                if end == "revoke":
                    web.revoked_at = utcnow()
                else:
                    web.expires_at = utcnow()-timedelta(minutes=1)
        assert (await c.get(path+"account")).status_code == 401


def test_total_reservation_concurrency_and_ownership():
    grant = Grant("one", "trial", utcnow()+timedelta(hours=1), 1)
    pair = ("fixture-a","fixture-b")
    limits = Limits(2,3,1600,900,retries=1)
    maximum = 9*2*(1600*2+900*3)
    ledger = Budget(maximum-1, dict.fromkeys(pair,limits))
    with pytest.raises(HTTPException):
        ledger.reserve(grant, "one", pair, 1600)
    ledger.remaining = 2*maximum
    for case in [("two",pair,140),("one",pair,1601),("one",(pair[0],"other"),100)]:
        with pytest.raises(HTTPException):
            ledger.reserve(grant,*case)
    assert ledger.reserve(grant,"one",pair,1600)==maximum
    assert ledger.remaining == maximum
    with pytest.raises(HTTPException):
        ledger.reserve(Grant("two","active",grant.until,1),"two",pair,500)
    ledger.finish("one")
    ledger.next_request.clear()
    with pytest.raises(HTTPException):
        ledger.reserve(grant,"one",pair,500)
    assert Grant("one","active",utcnow()-timedelta(days=1),3).status()=="expired"


def test_stripe_test_contract(monkeypatch):
    class Adapter:
        def create_session(self, payload, idempotency_key):
            assert payload["client_reference_id"]=="one" and idempotency_key
            return {"id":"cs_test_fixture","livemode":False}

        def subscription(self, sid):
            assert sid == "sub_fake"
            return dict(status="active",livemode=False,customer="cust",price_id="price_fixture",
                        interval="month",current_period_end=int(time.time())+600)

    secret=secrets.token_bytes(32)
    offer=Offer("price_fixture",123,"INR","month",5)
    monkeypatch.setattr(get_settings(),"ENVIRONMENT","production")
    with pytest.raises(HTTPException):
        SandboxBilling(offer,secret,Adapter())
    monkeypatch.setattr(get_settings(),"ENVIRONMENT","test")
    billing=SandboxBilling(offer,secret,Adapter())
    sid=billing.checkout("one","request")
    assert billing.checkout("one","request")==sid and not billing.grants
    data=dict(id=sid,mode="subscription",client_reference_id="one",payment_status="paid",customer="cust",
              amount_total=123,currency="inr",subscription="sub_fake")

    def event(item,kind="checkout.session.completed",eid="evt_1",live=False,age=0,key=secret):
        raw=json.dumps(dict(id=eid,type=kind,livemode=live,data={"object":item})).encode()
        stamp=str(int(time.time())-age)
        sig=hmac.new(key,stamp.encode()+b"."+raw,sha256).hexdigest()
        return billing.receive(raw,"t="+stamp+",v1="+sig)

    for change in [{"client_reference_id":"two"},{"amount_total":1},{"currency":"usd"},{"payment_status":"unpaid"}]:
        with pytest.raises(HTTPException):
            event(data|change)
    for opts in [{"live":True},{"age":390},{"key":b"wrong"}]:
        with pytest.raises(HTTPException):
            event(data,**opts)
    assert not billing.grants and event(data) and not event(data)
    assert billing.grants["one"][1].status()=="internal-test"
    assert event({"id":"sub_fake"},"customer.subscription.deleted","evt_2")
    assert billing.grants["one"][1].status()=="cancelled"
    with pytest.raises(HTTPException):
        event(data,eid="evt_3")


async def test_sandbox_http_uses_principal_and_raw_event_signature(monkeypatch):
    monkeypatch.setattr(get_settings(), "ENVIRONMENT", "test")
    class Adapter:
        def create_session(self, payload, idempotency_key):
            assert payload["client_reference_id"] == "expected"
            return {"id": "cs_test_http", "livemode": False}

        def subscription(self, sid):
            assert sid == "sub_http"
            return dict(status="active", livemode=False, customer="cust", price_id="price_fixture",
                        interval="month", current_period_end=int(time.time())+600)

    secret = secrets.token_bytes(32)
    billing = SandboxBilling(Offer("price_fixture", 123, "INR", "month", 5), secret, Adapter())
    principal = CurrentPrincipal(user_id="expected", email="test@example.org", session_id="web", is_verified=True)
    test_app = FastAPI()
    test_app.include_router(sandbox_router(billing, lambda: principal))
    async with httpx.AsyncClient(transport=httpx.ASGITransport(app=test_app), base_url="https://test") as c:
        assert (await c.post("/sandbox/checkout")).status_code == 422
        for _ in range(2):
            result = await c.post("/sandbox/checkout", json={"owner":"other","amount":1},
                                  headers={"Idempotency-Key":"http-request"})
            assert result.json() == {"session":"cs_test_http"} and not billing.grants
        item = dict(id="cs_test_http", mode="subscription", client_reference_id="expected", payment_status="paid",
                    customer="cust", amount_total=123, currency="inr", subscription="sub_http")
        raw = json.dumps(dict(id="evt_http", type="checkout.session.completed", livemode=False,
                              data={"object":item})).encode()
        stamp = str(int(time.time()))
        sig = hmac.new(secret, stamp.encode()+b"."+raw, sha256).hexdigest()
        headers = {"Stripe-Signature":"t="+stamp+",v1="+sig}
        assert (await c.post("/sandbox/webhook", content=raw+b" ", headers=headers)).status_code == 400
        assert not billing.grants
        for first in (True, False):
            result = await c.post("/sandbox/webhook", content=raw, headers=headers)
            assert result.json() == {"processed":first}
        assert billing.grants["expected"][1].status() == "internal-test"
        monkeypatch.setattr(get_settings(), "ENVIRONMENT", "production")
        assert (await c.post("/sandbox/webhook", content=raw, headers=headers)).status_code == 403
