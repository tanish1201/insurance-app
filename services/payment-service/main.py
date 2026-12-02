"""Payments: mock gateway with idempotency keys; the outcome is announced as an event."""
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import Depends, Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import DateTime, String, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, Session, mapped_column

from common.app import create_app
from common.auth import require
from common.db import Base, get_db, init_db
from common.events import publish
from common.http import call

ORDERS = "http://order-service:8004"


class Payment(Base):
    __tablename__ = "payments"
    id: Mapped[int] = mapped_column(primary_key=True)
    order_id: Mapped[int] = mapped_column(index=True)
    amount: Mapped[int]
    idempotency_key: Mapped[str] = mapped_column(String(100), unique=True)
    status: Mapped[str] = mapped_column(String(16))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))


def payment_out(p: Payment) -> dict:
    return {"id": p.id, "order_id": p.order_id, "amount": p.amount, "status": p.status,
            "idempotency_key": p.idempotency_key, "created_at": p.created_at.isoformat()}


@asynccontextmanager
async def lifespan(_):
    init_db()
    yield


app = create_app("payment-service", lifespan=lifespan)


class PaymentIn(BaseModel):
    order_id: int
    idempotency_key: str = Field(min_length=1, max_length=100)
    simulate_failure: bool = False


def existing(db: Session, key: str) -> Payment | None:
    return db.scalar(select(Payment).where(Payment.idempotency_key == key))


@app.post("/v1/payments", status_code=201)
def pay(body: PaymentIn, authorization: str = Header(None), user: dict = Depends(require("customer")),
        db: Session = Depends(get_db)):
    if prev := existing(db, body.idempotency_key):
        return JSONResponse(payment_out(prev))
    resp = call("GET", f"{ORDERS}/v1/orders/{body.order_id}", headers={"Authorization": authorization})
    if resp.status_code != 200:
        try:
            message = resp.json()["error"]["message"]
        except Exception:
            message = "Could not load the order"
        raise HTTPException(resp.status_code, message)
    order = resp.json()
    if order["status"] == "ACTIVE":
        raise HTTPException(409, "This order is already paid")
    if not order.get("proposal_complete"):
        raise HTTPException(409, "Complete the proposal form before payment")
    payment = Payment(order_id=order["id"], amount=order["premium"], idempotency_key=body.idempotency_key,
                      status="FAILED" if body.simulate_failure else "SUCCEEDED")
    db.add(payment)
    try:
        db.commit()
    except IntegrityError:  # a concurrent request with the same key won the race
        db.rollback()
        return JSONResponse(payment_out(existing(db, body.idempotency_key)))
    event = "payment.failed" if body.simulate_failure else "payment.succeeded"
    publish(event, {"payment_id": payment.id, "order_id": payment.order_id, "user_id": user["id"],
                    "amount": payment.amount})
    return payment_out(payment)
