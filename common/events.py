"""Async messaging over Redis Streams.

publish("payment.succeeded", {...}) appends an event.
start_consumer("order-service", {"payment.succeeded": handler}) runs a background thread.
Each service has its own consumer group, so a service that was down catches up on restart.
A handler that raises leaves the event unacknowledged; it is retried on the next start.
Handlers must be idempotent.
"""
import json
import logging
import os
import threading
import time

import redis

log = logging.getLogger("events")
r = redis.Redis.from_url(os.environ.get("REDIS_URL", "redis://redis:6379/0"), decode_responses=True,
                         socket_timeout=15)  # must exceed the 5 s XREADGROUP block


def publish(stream: str, data: dict) -> None:
    r.xadd(stream, {"data": json.dumps(data)})


def _ensure_groups(group: str, streams) -> None:
    for s in streams:
        try:
            r.xgroup_create(s, group, id="0", mkstream=True)
        except redis.ResponseError as e:
            if "BUSYGROUP" not in str(e):
                raise


def _handle(group: str, handlers: dict, resp) -> None:
    for stream, messages in resp or []:
        for msg_id, fields in messages:
            try:
                handlers[stream](json.loads(fields["data"]))
                r.xack(stream, group, msg_id)
            except Exception:
                log.exception("Handler failed for %s %s; will retry on restart", stream, msg_id)


def start_consumer(group: str, handlers: dict) -> None:
    consumer = os.environ.get("HOSTNAME", "consumer")

    def loop():
        replayed = False
        while True:
            try:
                if not replayed:
                    _ensure_groups(group, handlers)
                    # Unacknowledged events from a previous run first.
                    _handle(group, handlers, r.xreadgroup(group, consumer, {s: "0" for s in handlers}))
                    replayed = True
                resp = r.xreadgroup(group, consumer, {s: ">" for s in handlers}, count=20, block=5000)
                _handle(group, handlers, resp)
            except redis.RedisError:
                log.warning("Redis unavailable, retrying in 2s", exc_info=True)
                time.sleep(2)

    threading.Thread(target=loop, daemon=True, name=f"consumer-{group}").start()
