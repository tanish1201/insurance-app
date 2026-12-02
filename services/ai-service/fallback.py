"""Rule-based answers used when the LLM is unavailable (no key, timeout, bad output)."""
import re

METROS = {"mumbai", "delhi", "new delhi", "bengaluru", "bangalore", "chennai", "kolkata", "hyderabad", "pune"}
CITIES = METROS | {"ahmedabad", "jaipur", "lucknow", "kochi", "chandigarh", "indore", "nagpur", "surat", "bhopal",
                   "patna", "noida", "gurgaon", "gurugram", "coimbatore", "vadodara", "goa", "mysore", "nashik"}
ALIASES = {"blr": "bengaluru", "bombay": "mumbai", "bom": "mumbai", "del": "delhi", "ncr": "delhi", "hyd": "hyderabad",
           "madras": "chennai", "calcutta": "kolkata", "ccu": "kolkata", "maa": "chennai", "gurgaon": "gurugram"}
NUM_WORDS = {"one": 1, "two": 2, "three": 3, "four": 4, "a": 1, "an": 1}
STOPWORDS = set("""a an the is are was were be been am do does did i me my we our you your it its this that of
in on at to for from by with and or not no if so as what which who how when where why can could would should
will shall may might there their they them any all about under policy plan cover covered coverage insurance""".split())


def premium(plan: dict, ages: list[int], city: str) -> int:
    """Same formula as catalog-service quotes."""
    oldest = max(ages)
    age_factor = 1.0 if oldest < 30 else 1.3 if oldest < 45 else 1.9 if oldest < 60 else 2.8
    city_factor = 1.15 if city.strip().lower() in METROS else 1.0
    return round(plan["base_premium"] * age_factor * (1 + 0.6 * (len(ages) - 1)) * city_factor)


def parse_profile(messages: list[dict]) -> dict:
    """Extract ages, family size, city and budget from the user's messages."""
    text = " ".join(m["content"] for m in messages if m["role"] == "user").lower()
    budget = None
    money = r"(?:₹|rs\.?|inr|budget(?: of| is)?)\s*(\d[\d,]*(?:\.\d+)?)\s*(k|lakhs?|lacs?|l)?\b|(\d[\d,]*(?:\.\d+)?)\s*(k|lakhs?|lacs?)\b"
    for m in re.finditer(money, text):
        value = float((m.group(1) or m.group(3)).replace(",", ""))
        unit = m.group(2) or m.group(4) or ""
        budget = int(value * (1000 if unit == "k" else 100000 if unit.startswith("l") else 1))
    text = re.sub(money, " ", text)

    kids = 0
    for m in re.finditer(r"\b(\d|one|two|three|four|a|an)\s+(?:kids?|child(?:ren)?|sons?|daughters?)\b", text):
        kids += int(m.group(1)) if m.group(1).isdigit() else NUM_WORDS[m.group(1)]
    text = re.sub(r"\b\d\s+(?:kids?|child(?:ren)?|sons?|daughters?)\b", " kid ", text)
    if not kids:
        kids = len(re.findall(r"\b(?:kid|child|son|daughter)s?\b", text))
    spouse = bool(re.search(r"\b(?:wife|husband|spouse|married|partner)\b", text))
    parents = 2 if re.search(r"\bparents\b", text) else len(re.findall(r"\b(?:mother|father|mom|dad)\b", text))

    ages = [int(a) for a in re.findall(r"\b(\d{1,2})\b", text) if 0 < int(a) < 100]
    if ages or spouse or kids or parents:
        defaults = [ages[0] if ages else 30] * (1 + spouse) + [8] * kids + [62] * parents
        ages = (ages + defaults[len(ages):])[:6]

    names = sorted(CITIES | ALIASES.keys(), key=len, reverse=True)
    city = next((c for c in names if re.search(rf"\b{c}\b", text)), None)
    city = ALIASES.get(city, city)
    if not city:
        m = re.search(r"\b(?:live in|living in|based in|from|in)\s+([a-z]{3,})(?:\s([a-z]{3,}))?", text)
        if m and m.group(1) not in STOPWORDS:
            second = m.group(2) if m.group(2) and m.group(2) not in STOPWORDS else None
            city = f"{m.group(1)} {second}" if second else m.group(1)
    return {"ages": ages, "city": city.title() if city else None, "budget": budget}


def profile_note(p: dict) -> str:
    return (f"member ages={p['ages'] or 'unknown'}, city={p['city'] or 'unknown'}, "
            f"budget={'₹' + format(p['budget'], ',') if p['budget'] else 'unknown'}")


def advisor(profile: dict, quotes: list[dict]) -> tuple[str, list[int]]:
    """quotes: [{plan, premium}] sorted by premium."""
    if not (profile["ages"] or profile["city"] or profile["budget"]):
        return ("Happy to help you pick a plan! Could you tell me the ages of everyone to be covered, "
                "your city, and your yearly budget?"), []
    if not quotes:
        return "I can't reach our plan catalogue right now. Please try again in a minute.", []
    budget = profile["budget"]
    fits = [q for q in quotes if budget is None or q["premium"] <= budget]
    picks = sorted(sorted(fits, key=lambda q: -q["plan"]["sum_insured"])[:3], key=lambda q: q["premium"]) or quotes[:3]
    who = f"{len(profile['ages'])} member(s), oldest {max(profile['ages'])}" if profile["ages"] else "1 adult (age 30 assumed)"
    head = f"For {who} in {profile['city'] or 'your city'}"
    if budget and not fits:
        head += f", nothing fits ₹{budget:,}; the most affordable options are"
    elif budget:
        head += f" within ₹{budget:,}/year, these give the most cover"
    else:
        head += ", the most affordable options are"
    lines = [f"- {q['plan']['insurer_name']} {q['plan']['name']}: ₹{q['premium']:,}/yr, "
             f"₹{q['plan']['sum_insured'] / 100000:g} lakh cover, {fact(q['plan'])}" for q in picks]
    return head + ":\n" + "\n".join(lines) + "\nOpen a plan to see its exact quote and policy details.", \
        [q["plan"]["id"] for q in picks]


def fact(plan: dict) -> str:
    if plan.get("copay_percent"):
        return f"{plan['copay_percent']}% co-pay"
    if plan.get("features"):
        return plan["features"][0]
    return f"{csr(plan)}% claims settled"


def csr(plan: dict) -> str:
    """Claim settlement ratio as a percentage (catalog may send 0.94 or 94)."""
    r = plan.get("claim_settlement_ratio") or 0
    return f"{round(r * 100 if r <= 1 else r, 1):g}"


def summary(plan: dict) -> dict:
    lakh = f"₹{plan['sum_insured'] / 100000:g} lakh"
    text = (f"{plan['name']} by {plan['insurer_name']} covers hospital bills up to {lakh} a year, "
            f"from a base premium of ₹{plan['base_premium']:,}. "
            f"The insurer settles {csr(plan)}% of claims.")
    highlights = [f"Sum insured of {lakh}", *plan.get("features", [])[:3],
                  f"Claim settlement ratio {csr(plan)}%"][:5]
    watch = [f"{plan['waiting_period_months']}-month waiting period for pre-existing conditions"
             if plan.get("waiting_period_months") else None,
             f"{plan['copay_percent']}% co-pay on every claim" if plan.get("copay_percent") else None,
             f"Room rent: {plan['room_rent_limit']}" if plan.get("room_rent_limit")
             and "no" not in plan["room_rent_limit"].lower() else None]
    watch = [w for w in watch if w] + ["Read the policy text for exclusions and sub-limits"]
    return {"summary": text, "highlights": highlights, "watch_outs": watch[:4]}


def clauses(policy_text: str) -> list[str]:
    parts = [p.strip() for p in re.split(r"\n\s*\n", policy_text) if p.strip()]
    if len(parts) < 3:
        parts = [p.strip() for p in policy_text.splitlines() if p.strip()]
    if len(parts) < 3:
        parts = [p.strip() for p in re.split(r"(?<=[.!?])\s+", policy_text) if p.strip()]
    return parts


def words(text: str) -> set[str]:
    return {w.rstrip("s") for w in re.findall(r"[a-z0-9-]+", text.lower()) if w not in STOPWORDS and len(w) > 1}


def ask(policy_text: str, question: str) -> tuple[str, str | None]:
    q = words(question)
    scored = [(len(q & words(c)), c) for c in clauses(policy_text)]
    score, best = max(scored, default=(0, None), key=lambda s: s[0])
    if not score:
        return "I couldn't find anything about that in this policy's text. Please check with the insurer.", None
    return f"Here's what the policy says about that: {best}", best
