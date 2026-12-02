"""Catalog: insurers, plans and premium quotes."""
from contextlib import asynccontextmanager

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from common.app import create_app
from common.auth import require
from common.db import get_db, init_db
from common.events import publish
from models import Plan
from seed import seed

METROS = {"mumbai", "delhi", "new delhi", "bengaluru", "bangalore", "chennai", "kolkata", "hyderabad", "pune"}


@asynccontextmanager
async def lifespan(_):
    init_db()
    seed()
    yield


app = create_app("catalog-service", lifespan=lifespan)


class Member(BaseModel):
    age: int = Field(ge=0, le=120)


class QuoteRequest(BaseModel):
    members: list[Member] = Field(min_length=1, max_length=6)
    city: str
    sum_insured: int | None = None
    plan_ids: list[int] | None = None


class PlanIn(BaseModel):
    name: str = Field(min_length=1)
    sum_insured: int = Field(gt=0)
    base_premium: int = Field(gt=0)
    features: list[str] = []
    waiting_period_months: int = Field(ge=0)
    copay_percent: int = Field(ge=0, le=100)
    room_rent_limit: str
    policy_text: str


def plan_out(p: Plan, detail: bool = False) -> dict:
    out = {"id": p.id, "insurer_id": p.insurer_id, "insurer_name": p.insurer.name,
           "claim_settlement_ratio": p.insurer.claim_settlement_ratio, "name": p.name,
           "sum_insured": p.sum_insured, "base_premium": p.base_premium, "features": p.features,
           "waiting_period_months": p.waiting_period_months, "copay_percent": p.copay_percent,
           "room_rent_limit": p.room_rent_limit, "created_at": p.created_at.isoformat()}
    if detail:
        out["policy_text"] = p.policy_text
    return out


def age_factor(age: int) -> float:
    return 1.0 if age < 30 else 1.3 if age < 45 else 1.9 if age < 60 else 2.8


def premium(base: int, members: list[Member], city: str) -> int:
    city_factor = 1.15 if city.strip().lower() in METROS else 1.0
    oldest = max(m.age for m in members)
    return round(base * age_factor(oldest) * (1 + 0.6 * (len(members) - 1)) * city_factor)


@app.get("/v1/catalog/plans")
def list_plans(db: Session = Depends(get_db)):
    return [plan_out(p) for p in db.scalars(select(Plan).order_by(Plan.id))]


@app.get("/v1/catalog/plans/{plan_id}")
def get_plan(plan_id: int, db: Session = Depends(get_db)):
    plan = db.get(Plan, plan_id)
    if not plan:
        raise HTTPException(404, "Plan not found")
    return plan_out(plan, detail=True)


@app.post("/v1/catalog/quotes")
def quotes(body: QuoteRequest, db: Session = Depends(get_db)):
    q = select(Plan)
    if body.sum_insured is not None:
        q = q.where(Plan.sum_insured >= body.sum_insured)
    if body.plan_ids is not None:
        q = q.where(Plan.id.in_(body.plan_ids))
    result = [{"plan": plan_out(p), "premium": premium(p.base_premium, body.members, body.city)}
              for p in db.scalars(q)]
    return sorted(result, key=lambda r: r["premium"])


@app.get("/v1/catalog/insurer/plans")
def insurer_plans(user: dict = Depends(require("insurer")), db: Session = Depends(get_db)):
    q = select(Plan).where(Plan.insurer_id == user["insurer_id"]).order_by(Plan.id)
    return [plan_out(p) for p in db.scalars(q)]


@app.post("/v1/catalog/insurer/plans", status_code=201)
def create_plan(body: PlanIn, user: dict = Depends(require("insurer")), db: Session = Depends(get_db)):
    if user["insurer_id"] is None:
        raise HTTPException(403, "Your account is not linked to an insurer")
    plan = Plan(insurer_id=user["insurer_id"], **body.model_dump())
    db.add(plan)
    db.commit()
    publish("plan.published", {"plan_id": plan.id, "insurer_id": plan.insurer_id, "name": plan.name})  # RAG re-index
    return plan_out(db.get(Plan, plan.id), detail=True)
