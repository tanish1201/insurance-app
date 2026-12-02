"""Cart: one JSON list per customer in Redis, expiring after 24 h of inactivity."""
import json
import os

import redis
from fastapi import Depends, HTTPException
from pydantic import BaseModel, Field

from common.app import create_app
from common.auth import require
from common.http import call

CATALOG = "http://catalog-service:8002"
TTL = 24 * 3600

app = create_app("cart-service")
r = redis.Redis.from_url(os.environ["REDIS_URL"], decode_responses=True)
customer = require("customer")


class Member(BaseModel):
    age: int = Field(ge=0, le=120)


class ItemIn(BaseModel):
    plan_id: int
    members: list[Member] = Field(min_length=1, max_length=6)
    city: str = Field(min_length=1)


def load(user_id: int) -> list[dict]:
    raw = r.get(f"cart:{user_id}")
    return json.loads(raw) if raw else []


def save(user_id: int, items: list[dict]) -> dict:
    r.set(f"cart:{user_id}", json.dumps(items), ex=TTL)
    return {"items": items}


@app.get("/v1/cart")
def get_cart(user: dict = Depends(customer)):
    return {"items": load(user["id"])}


@app.post("/v1/cart/items")
def add_item(body: ItemIn, user: dict = Depends(customer)):
    members = [m.model_dump() for m in body.members]
    resp = call("POST", f"{CATALOG}/v1/catalog/quotes", timeout=2,
                json={"members": members, "city": body.city, "plan_ids": [body.plan_id]})
    if resp.status_code != 200:
        raise HTTPException(resp.status_code, resp.json().get("error", {}).get("message", "Quote failed"))
    if not resp.json():
        raise HTTPException(404, "Plan not found")
    quote = resp.json()[0]
    plan = quote["plan"]
    item = {"plan_id": plan["id"], "plan_name": plan["name"], "insurer_id": plan["insurer_id"],
            "insurer_name": plan["insurer_name"], "sum_insured": plan["sum_insured"],
            "members": members, "city": body.city, "premium": quote["premium"]}
    items = [i for i in load(user["id"]) if i["plan_id"] != body.plan_id] + [item]
    return save(user["id"], items)


@app.delete("/v1/cart/items/{plan_id}")
def remove_item(plan_id: int, user: dict = Depends(customer)):
    return save(user["id"], [i for i in load(user["id"]) if i["plan_id"] != plan_id])
