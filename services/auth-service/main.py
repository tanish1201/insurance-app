"""Identity: signup, login, JWT issue, roles."""
import logging
from contextlib import asynccontextmanager
from typing import Literal

from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import String, select
from sqlalchemy.orm import Mapped, Session, mapped_column

from common.app import create_app
from common.auth import create_token, current_user, hash_password, verify_password
from common.db import Base, SessionLocal, get_db, init_db
from common.events import publish


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    email: Mapped[str] = mapped_column(String(255), unique=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    name: Mapped[str] = mapped_column(String(120))
    role: Mapped[str] = mapped_column(String(20))
    insurer_id: Mapped[int | None]


class SignupIn(BaseModel):
    email: str = Field(pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=6)
    name: str = Field(min_length=1, max_length=120)
    role: Literal["customer", "insurer"]
    insurer_id: int | None = None


class LoginIn(BaseModel):
    email: str
    password: str


DEMO_USERS = [
    ("customer@demo.com", "Demo Customer", "customer", None),
    ("insurer@demo.com", "Suraksha Health Admin", "insurer", 1),
]


def seed() -> None:
    with SessionLocal() as db:
        for email, name, role, insurer_id in DEMO_USERS:
            if not db.scalar(select(User).where(User.email == email)):
                db.add(User(email=email, password_hash=hash_password("demo1234"), name=name,
                            role=role, insurer_id=insurer_id))
        db.commit()


@asynccontextmanager
async def lifespan(_):
    init_db()
    seed()
    yield


app = create_app("auth-service", lifespan=lifespan)


def user_out(u: User) -> dict:
    return {"id": u.id, "email": u.email, "name": u.name, "role": u.role, "insurer_id": u.insurer_id}


def auth_response(u: User) -> dict:
    return {"token": create_token(u.id, u.role, u.name, u.insurer_id), "user": user_out(u)}


@app.post("/v1/auth/signup", status_code=201)
def signup(body: SignupIn, db: Session = Depends(get_db)):
    email = body.email.strip().lower()
    if body.role == "insurer" and not body.insurer_id:
        raise HTTPException(400, "Insurer accounts need an insurer_id")
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(409, "An account with this email already exists")
    user = User(email=email, password_hash=hash_password(body.password), name=body.name.strip(),
                role=body.role, insurer_id=body.insurer_id if body.role == "insurer" else None)
    db.add(user)
    db.commit()
    try:
        publish("user.registered", {"user_id": user.id, "email": user.email, "name": user.name})
    except Exception:  # signup must not fail because the event bus is down
        logging.exception("Could not publish user.registered")
    return auth_response(user)


@app.post("/v1/auth/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.strip().lower()))
    if not user or not verify_password(body.password, user.password_hash):
        raise HTTPException(401, "Wrong email or password")
    return auth_response(user)


@app.get("/v1/auth/me")
def me(claims: dict = Depends(current_user), db: Session = Depends(get_db)):
    user = db.get(User, claims["id"])
    if not user:
        raise HTTPException(404, "User not found")
    return user_out(user)
