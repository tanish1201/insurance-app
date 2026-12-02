"""Turns domain events into in-app notifications (and a logged "email sent")."""
import logging
from contextlib import asynccontextmanager
from datetime import datetime, timezone

from fastapi import Depends
from sqlalchemy import String, select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Mapped, Session, mapped_column

from common.app import create_app
from common.auth import current_user
from common.db import Base, SessionLocal, get_db, init_db
from common.events import start_consumer

log = logging.getLogger("notifications")


class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[int] = mapped_column(primary_key=True)
    event_key: Mapped[str] = mapped_column(String(120), unique=True)  # makes redelivery harmless
    user_id: Mapped[int] = mapped_column(index=True)
    type: Mapped[str] = mapped_column(String(40))
    message: Mapped[str] = mapped_column(String(500))
    read: Mapped[bool] = mapped_column(default=False)
    created_at: Mapped[datetime] = mapped_column(default=lambda: datetime.now(timezone.utc))


MESSAGES = {
    "user.registered": lambda e: f"Welcome to InsureAI, {e['name']}! Get a quote or ask the AI Advisor to start.",
    "order.created": lambda e: f"Order #{e['order_id']} for {e['plan_name']} created. Pay ₹{e['premium']:,} to activate it.",
    "payment.succeeded": lambda e: f"Payment of ₹{e['amount']:,} received for order #{e['order_id']}.",
    "payment.failed": lambda e: f"Payment for order #{e['order_id']} failed. You can try again from the checkout page.",
    "order.activated": lambda e: f"Your {e['plan_name']} policy is active. Policy number {e['policy_number']}.",
}


def handler(stream: str):
    def handle(event: dict) -> None:
        ref = event.get("payment_id") or event.get("order_id") or event.get("user_id")
        with SessionLocal() as db:
            db.add(Notification(event_key=f"{stream}:{ref}", user_id=event["user_id"], type=stream,
                                message=MESSAGES[stream](event)))
            try:
                db.commit()
                log.info("Email sent to user %s: %s", event["user_id"], stream)
            except IntegrityError:
                db.rollback()  # already delivered
    return handle


@asynccontextmanager
async def lifespan(_):
    init_db()
    start_consumer("notification-service", {stream: handler(stream) for stream in MESSAGES})
    yield


app = create_app("notification-service", lifespan=lifespan)


@app.get("/v1/notifications")
def list_notifications(user: dict = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Notification).where(Notification.user_id == user["id"])
                      .order_by(Notification.id.desc()).limit(20))
    return [{"id": n.id, "type": n.type, "message": n.message, "read": n.read,
             "created_at": n.created_at.isoformat()} for n in rows]


@app.post("/v1/notifications/read-all")
def read_all(user: dict = Depends(current_user), db: Session = Depends(get_db)):
    db.execute(update(Notification).where(Notification.user_id == user["id"]).values(read=True))
    db.commit()
    return {"ok": True}
