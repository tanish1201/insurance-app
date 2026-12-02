"""Token auth shared by every service. Each service verifies the JWT itself (zero-trust)."""
import hashlib
import hmac
import os
import time

import jwt
from fastapi import Depends, Header, HTTPException

SECRET = os.environ["JWT_SECRET"]
ALGO = "HS256"


def hash_password(password: str) -> str:
    salt = os.urandom(16)
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 200_000)
    return f"{salt.hex()}:{digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    salt, digest = stored.split(":")
    check = hashlib.pbkdf2_hmac("sha256", password.encode(), bytes.fromhex(salt), 200_000)
    return hmac.compare_digest(check.hex(), digest)


def create_token(user_id: int, role: str, name: str, insurer_id: int | None) -> str:
    claims = {"sub": str(user_id), "role": role, "name": name, "insurer_id": insurer_id,
              "exp": int(time.time()) + 24 * 3600}
    return jwt.encode(claims, SECRET, algorithm=ALGO)


def decode_token(token: str) -> dict:
    """Raises HTTPException(401) if the token is missing, expired or forged."""
    try:
        c = jwt.decode(token, SECRET, algorithms=[ALGO])
    except jwt.PyJWTError:
        raise HTTPException(401, "Invalid or expired token")
    return {"id": int(c["sub"]), "role": c["role"], "name": c["name"], "insurer_id": c.get("insurer_id")}


def current_user(authorization: str | None = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Login required")
    return decode_token(authorization.removeprefix("Bearer "))


def require(role: str):
    """FastAPI dependency: the caller must be logged in with this role."""
    def dep(user: dict = Depends(current_user)) -> dict:
        if user["role"] != role:
            raise HTTPException(403, f"Only {role}s can do this")
        return user
    return dep
