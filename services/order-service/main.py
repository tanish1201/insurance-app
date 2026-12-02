"""Orders: checkout from the cart, proposal form (KYC + disclosures + consents), activation via payment events."""
import re
from contextlib import asynccontextmanager
from datetime import date, datetime, timezone
from typing import Annotated, Literal

from fastapi import Depends, Header, HTTPException
from pydantic import AfterValidator, BaseModel, Field, StringConstraints, model_validator
from pydantic_core import PydanticCustomError
from sqlalchemy import JSON, DateTime, String, select, text
from sqlalchemy.orm import Mapped, Session, mapped_column

from common.app import create_app
from common.auth import require
from common.db import Base, SessionLocal, engine, get_db, init_db
from common.events import publish, start_consumer
from common.http import Unavailable, call

CART = "http://cart-service:8003"


class Order(Base):
    __tablename__ = "orders"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(index=True)
    plan_id: Mapped[int]
    insurer_id: Mapped[int] = mapped_column(index=True)
    plan_name: Mapped[str] = mapped_column(String(120))
    insurer_name: Mapped[str] = mapped_column(String(120))
    members: Mapped[list] = mapped_column(JSON)
    city: Mapped[str] = mapped_column(String(120))
    premium: Mapped[int]
    status: Mapped[str] = mapped_column(String(16), default="PENDING")
    policy_number: Mapped[str | None] = mapped_column(String(32))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    proposal: Mapped[dict | None] = mapped_column(JSON)  # ID numbers are stored masked
    proposal_submitted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    terms_version: Mapped[str | None] = mapped_column(String(16))
    underwriting_note: Mapped[str | None] = mapped_column(String(200))


# create_all never alters an existing table, so add the proposal columns idempotently.
MIGRATIONS = [
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS proposal JSON",
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS proposal_submitted_at TIMESTAMPTZ",
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS terms_version VARCHAR(16)",
    "ALTER TABLE orders ADD COLUMN IF NOT EXISTS underwriting_note VARCHAR(200)",
]


def migrate() -> None:
    with engine.begin() as conn:
        for stmt in MIGRATIONS:
            conn.execute(text(stmt))


def order_out(o: Order) -> dict:
    return {"id": o.id, "user_id": o.user_id, "plan_id": o.plan_id, "insurer_id": o.insurer_id,
            "plan_name": o.plan_name, "insurer_name": o.insurer_name, "members": o.members, "city": o.city,
            "premium": o.premium, "status": o.status, "policy_number": o.policy_number,
            "created_at": o.created_at.isoformat(), "proposal_complete": o.proposal is not None,
            "underwriting_note": o.underwriting_note}


def on_payment_succeeded(event: dict) -> None:
    with SessionLocal() as db:
        order = db.get(Order, event["order_id"], with_for_update=True)
        if not order or order.status == "ACTIVE":
            return
        order.status = "ACTIVE"
        order.policy_number = f"IA-2026-{order.id:06d}"
        db.commit()
        publish("order.activated", {"order_id": order.id, "user_id": order.user_id,
                                    "plan_name": order.plan_name, "policy_number": order.policy_number})


def on_payment_failed(event: dict) -> None:
    with SessionLocal() as db:
        order = db.get(Order, event["order_id"], with_for_update=True)
        if order and order.status == "PENDING":
            order.status = "FAILED"
            db.commit()


@asynccontextmanager
async def lifespan(_):
    init_db()
    migrate()
    start_consumer("order-service", {"payment.succeeded": on_payment_succeeded,
                                     "payment.failed": on_payment_failed})
    yield


app = create_app("order-service", lifespan=lifespan)
customer = require("customer")


class CheckoutIn(BaseModel):
    plan_id: int


def upstream_error(resp) -> HTTPException:
    try:
        message = resp.json()["error"]["message"]
    except Exception:
        message = "Upstream request failed"
    return HTTPException(resp.status_code, message)


@app.post("/v1/orders/checkout", status_code=201)
def checkout(body: CheckoutIn, authorization: str = Header(None), user: dict = Depends(customer),
             db: Session = Depends(get_db)):
    headers = {"Authorization": authorization}
    resp = call("GET", f"{CART}/v1/cart", headers=headers)
    if resp.status_code != 200:
        raise upstream_error(resp)
    item = next((i for i in resp.json()["items"] if i["plan_id"] == body.plan_id), None)
    if not item:
        raise HTTPException(404, "This plan is not in your cart")
    order = Order(user_id=user["id"], plan_id=item["plan_id"], insurer_id=item["insurer_id"],
                  plan_name=item["plan_name"], insurer_name=item["insurer_name"], members=item["members"],
                  city=item["city"], premium=item["premium"])
    db.add(order)
    db.commit()
    publish("order.created", {"order_id": order.id, "user_id": order.user_id,
                              "plan_name": order.plan_name, "premium": order.premium})
    try:
        call("DELETE", f"{CART}/v1/cart/items/{body.plan_id}", headers=headers)
    except Unavailable:
        pass  # the order exists; a stale cart item is harmless
    return order_out(order)


@app.get("/v1/orders")
def list_orders(user: dict = Depends(customer), db: Session = Depends(get_db)):
    q = select(Order).where(Order.user_id == user["id"]).order_by(Order.id.desc())
    return [order_out(o) for o in db.scalars(q)]


@app.get("/v1/orders/insurer/sales")
def insurer_sales(user: dict = Depends(require("insurer")), db: Session = Depends(get_db)):
    q = select(Order).where(Order.insurer_id == user["insurer_id"], Order.status == "ACTIVE").order_by(Order.id.desc())
    orders = list(db.scalars(q))
    by_plan: dict[int, dict] = {}
    for o in orders:
        row = by_plan.setdefault(o.plan_id, {"plan_id": o.plan_id, "plan_name": o.plan_name,
                                             "policies": 0, "premium": 0})
        row["policies"] += 1
        row["premium"] += o.premium
    return {"total_policies": len(orders), "total_premium": sum(o.premium for o in orders),
            "by_plan": sorted(by_plan.values(), key=lambda r: -r["premium"]),
            "recent": [order_out(o) for o in orders[:10]]}


@app.get("/v1/orders/{order_id}")
def get_order(order_id: int, user: dict = Depends(customer), db: Session = Depends(get_db)):
    return order_out(owned_order(db, order_id, user))


# ---------------------------------------------------------------- proposal form

TERMS_VERSION = "2026-12"
NOTE_MEDICAL = ("Medical underwriting may be required: the insurer may ask for a health check-up "
                "or apply a premium loading.")
NOTE_STANDARD = "Standard acceptance: no medical check-up expected."


def owned_order(db: Session, order_id: int, user: dict, lock: bool = False) -> Order:
    order = db.get(Order, order_id, with_for_update=lock)
    if not order or order.user_id != user["id"]:
        raise HTTPException(404, "Order not found")
    return order


def age_on(dob: date, today: date | None = None) -> int:
    today = today or date.today()
    return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))


def _matches(pattern: str, message: str) -> AfterValidator:
    def check(v: str) -> str:
        if not re.fullmatch(pattern, v):
            raise PydanticCustomError("format", message)
        return v
    return AfterValidator(check)


def _valid_dob(v: date) -> date:
    if v > date.today():
        raise PydanticCustomError("future_date", "Date of birth cannot be in the future")
    if v.year < 1900:
        raise PydanticCustomError("old_date", "Enter a valid date of birth")
    return v


def _clean(n: int, x: int = 1):
    return Annotated[str, StringConstraints(strip_whitespace=True, min_length=x, max_length=n)]


Name = _clean(100, 2)
Text = _clean(200)
Dob = Annotated[date, AfterValidator(_valid_dob)]
Gender = Literal["male", "female", "other"]
Relationship = Literal["self", "spouse", "son", "daughter", "father", "mother", "other"]
Condition = Literal["diabetes", "hypertension", "heart_disease", "thyroid", "asthma", "cancer",
                    "kidney_disease", "other"]
OptText = Annotated[str | None, StringConstraints(strip_whitespace=True, max_length=1000)]


class Proposer(BaseModel):
    full_name: Name
    dob: Dob
    gender: Gender
    mobile: Annotated[_clean(10, 0), _matches(r"[6-9]\d{9}", "Enter a 10-digit mobile number starting with 6, 7, 8 or 9")]
    email: Annotated[Text, _matches(r"[^@\s]+@[^@\s]+\.[^@\s]+", "Enter a valid email address")]
    address_line: _clean(300, 5)
    city: Text
    state: Text
    pincode: Annotated[_clean(6, 0), _matches(r"[1-9]\d{5}", "Enter a valid 6-digit PIN code")]
    occupation: Text
    annual_income: Literal["<5L", "5-10L", "10-25L", ">25L"]


ID_FORMATS = {
    "PAN": (r"[A-Z]{5}[0-9]{4}[A-Z]", "PAN must look like ABCDE1234F (5 letters, 4 digits, 1 letter)"),
    "AADHAAR": (r"\d{12}", "Aadhaar number must be 12 digits"),
    "PASSPORT": (r"[A-Z][0-9]{7}", "Passport number must be 1 letter followed by 7 digits, e.g. K1234567"),
    "VOTER_ID": (r"[A-Z]{3}[0-9]{7}", "Voter ID must be 3 letters followed by 7 digits, e.g. ABC1234567"),
    "DRIVING_LICENCE": (r"[A-Z]{2}[0-9]{2}[A-Z0-9]{9,13}", "Enter a valid driving licence number, e.g. MH1220110012345"),
}


class Kyc(BaseModel):
    id_type: Literal["PAN", "AADHAAR", "PASSPORT", "VOTER_ID", "DRIVING_LICENCE"]
    id_number: Annotated[str, StringConstraints(strip_whitespace=True, to_upper=True, min_length=4, max_length=24)]
    ckyc_number: Annotated[str | None, StringConstraints(strip_whitespace=True, max_length=20)] = None

    @model_validator(mode="after")
    def check_id(self):
        self.id_number = re.sub(r"[\s-]", "", self.id_number)
        pattern, message = ID_FORMATS[self.id_type]
        if not re.fullmatch(pattern, self.id_number):
            raise PydanticCustomError("id_format", message)
        self.ckyc_number = self.ckyc_number or None
        if self.ckyc_number and not re.fullmatch(r"\d{14}", self.ckyc_number):
            raise PydanticCustomError("ckyc_format", "CKYC number must be 14 digits")
        return self


class ProposalMember(BaseModel):
    full_name: Name
    relationship: Relationship
    dob: Dob
    gender: Gender
    height_cm: int = Field(ge=30, le=250)
    weight_kg: int = Field(ge=2, le=300)
    conditions: list[Condition] = Field(default_factory=list, max_length=8)
    condition_details: OptText = None
    medications: OptText = None
    hospitalised_last_4_years: bool
    tobacco: bool
    alcohol: bool

    @model_validator(mode="after")
    def details_for_conditions(self):
        if self.conditions and not self.condition_details:
            raise PydanticCustomError("details", "Describe the medical conditions you ticked")
        return self


class Nominee(BaseModel):
    full_name: Name
    relationship: Relationship
    dob: Dob
    appointee_name: Annotated[str | None, StringConstraints(strip_whitespace=True, max_length=100)] = None


class PreviousPolicy(BaseModel):
    has_previous: bool
    insurer: Annotated[str | None, StringConstraints(strip_whitespace=True, max_length=120)] = None
    policy_number: Annotated[str | None, StringConstraints(strip_whitespace=True, max_length=40)] = None


class Declarations(BaseModel):
    info_true: bool
    read_policy_wording: bool
    free_look_ack: bool
    data_consent: bool
    kyc_consent: bool
    terms_accepted: bool


class ProposalIn(BaseModel):
    proposer: Proposer
    kyc: Kyc
    members: list[ProposalMember] = Field(min_length=1, max_length=6)
    nominee: Nominee
    previous_policy: PreviousPolicy
    declarations: Declarations


DECLARATION_TEXT = {
    "info_true": "confirm the information is true and complete",
    "read_policy_wording": "confirm you have read the policy wording and Customer Information Sheet",
    "free_look_ack": "acknowledge the 30-day free-look period",
    "data_consent": "consent to processing of your personal and health data under the DPDP Act 2023",
    "kyc_consent": "consent to KYC verification",
    "terms_accepted": "accept the Terms & Conditions",
}


def mask(value: str | None) -> str | None:
    """Keep only the last 4 characters: ABCDE1234F -> XXXXXX234F."""
    return "X" * max(len(value) - 4, 0) + value[-4:] if value else value


def cross_check(p: ProposalIn, order: Order) -> None:
    """Checks that span fields or need the order. Raises 422 with a human message."""
    if age_on(p.proposer.dob) < 18:
        raise HTTPException(422, "The proposer must be at least 18 years old")
    if len(p.members) != len(order.members):
        raise HTTPException(422, f"This order covers {len(order.members)} member(s) but the proposal lists "
                                 f"{len(p.members)}")
    for i, (m, quoted) in enumerate(zip(p.members, order.members), start=1):
        age = age_on(m.dob)
        if abs(age - quoted["age"]) > 1:
            raise HTTPException(422, f"Member {i} ({m.full_name}): date of birth gives age {age}, but the quote "
                                     f"was for age {quoted['age']}. Get a new quote if the age is different.")
    if age_on(p.nominee.dob) < 18 and not p.nominee.appointee_name:
        raise HTTPException(422, "The nominee is under 18, so an appointee is required")
    pp = p.previous_policy
    if pp.has_previous and not (pp.insurer and pp.policy_number):
        raise HTTPException(422, "Enter the previous insurer and policy number (needed for portability)")
    missing = [DECLARATION_TEXT[k] for k, v in p.declarations.model_dump().items() if not v]
    if missing:
        raise HTTPException(422, f"Please {missing[0]} before submitting")


def underwriting_note(p: ProposalIn) -> str:
    risky = any(age_on(m.dob) >= 60 or m.conditions or m.hospitalised_last_4_years or m.tobacco for m in p.members)
    return NOTE_MEDICAL if risky else NOTE_STANDARD


@app.put("/v1/orders/{order_id}/proposal")
def submit_proposal(order_id: int, body: ProposalIn, user: dict = Depends(customer), db: Session = Depends(get_db)):
    order = owned_order(db, order_id, user, lock=True)
    if order.status not in ("PENDING", "FAILED"):
        raise HTTPException(409, "This policy is already issued, so the proposal can no longer be changed")
    cross_check(body, order)
    data = body.model_dump(mode="json")
    if not body.previous_policy.has_previous:
        data["previous_policy"].update(insurer=None, policy_number=None)
    data["kyc"]["id_number"] = mask(body.kyc.id_number)
    data["kyc"]["ckyc_number"] = mask(body.kyc.ckyc_number)
    order.proposal = data
    order.proposal_submitted_at = datetime.now(timezone.utc)
    order.terms_version = TERMS_VERSION
    order.underwriting_note = underwriting_note(body)
    db.commit()
    return order_out(order)


@app.get("/v1/orders/{order_id}/proposal")
def get_proposal(order_id: int, user: dict = Depends(customer), db: Session = Depends(get_db)):
    order = owned_order(db, order_id, user)
    if order.proposal is None:
        raise HTTPException(404, "No proposal has been submitted for this order yet")
    submitted = order.proposal_submitted_at.isoformat() if order.proposal_submitted_at else None
    return {**order.proposal, "terms_version": order.terms_version, "submitted_at": submitted}
