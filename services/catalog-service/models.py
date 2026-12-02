from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from common.db import Base


class Insurer(Base):
    __tablename__ = "insurers"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    claim_settlement_ratio: Mapped[float]


class Plan(Base):
    __tablename__ = "plans"
    id: Mapped[int] = mapped_column(primary_key=True)
    insurer_id: Mapped[int] = mapped_column(ForeignKey("insurers.id"))
    name: Mapped[str] = mapped_column(String(120))
    sum_insured: Mapped[int]
    base_premium: Mapped[int]
    features: Mapped[list] = mapped_column(JSON)
    waiting_period_months: Mapped[int]
    copay_percent: Mapped[int]
    room_rent_limit: Mapped[str] = mapped_column(String(120))
    policy_text: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    insurer: Mapped[Insurer] = relationship(lazy="joined")
