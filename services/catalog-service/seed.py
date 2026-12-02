"""Demo catalog: 4 fictional insurers x 3 plans. Policy text is generated from each plan's
structured fields so the two can never disagree."""
from sqlalchemy import select

from common.db import SessionLocal
from models import Insurer, Plan

INSURERS = [
    ("Suraksha Health", 0.94),
    ("Arogya Shield", 0.91),
    ("CareNest Insurance", 0.97),
    ("Lifeline General", 0.89),
]

# insurer_index, name, sum_insured, base_premium, waiting_months, copay, copay_seniors_only,
# room_rent_limit, pre_days, post_days, ncb_percent, ncb_max, features
PLANS = [
    (0, "Suraksha Basic Care", 300000, 4200, 48, 20, True, "1% of sum insured per day", 30, 60, 10, 50,
     ["Cashless at 6,500+ network hospitals", "Covers 140+ day-care procedures",
      "10% no-claim bonus per year", "Lowest premium for young families"]),
    (0, "Suraksha Family Plus", 1000000, 9800, 36, 0, False, "Single private room", 60, 90, 20, 100,
     ["No co-payment at any age", "Single private room covered", "AYUSH treatment up to sum insured",
      "Free annual health check-up", "20% no-claim bonus per year"]),
    (0, "Suraksha Elite", 2500000, 17800, 24, 0, False, "No limit", 90, 180, 50, 100,
     ["No room rent limit", "Pre-existing diseases covered after 24 months",
      "Global second opinion", "50% no-claim bonus per year", "180 days post-hospitalisation"]),
    (1, "Arogya Essential", 500000, 5400, 48, 20, True, "1% of sum insured per day", 30, 60, 10, 50,
     ["Affordable cover for first-time buyers", "Day-care procedures covered",
      "Ambulance up to Rs 2,000 per claim", "Tax benefit under Section 80D"]),
    (1, "Arogya Shield Comfort", 1000000, 10500, 36, 10, False, "Single private room", 60, 90, 25, 100,
     ["Single private room covered", "AYUSH treatment covered", "25% no-claim bonus per year",
      "Restore benefit once a year", "Cashless at 8,000+ hospitals"]),
    (1, "Arogya Shield Supreme", 2000000, 15900, 24, 0, False, "No limit", 90, 180, 50, 100,
     ["No room rent limit", "No co-payment", "Pre-existing diseases covered after 24 months",
      "Unlimited restore benefit", "Organ donor expenses covered", "Air ambulance up to Rs 2.5 lakh"]),
    (2, "CareNest Starter", 300000, 3900, 48, 20, True, "1% of sum insured per day", 30, 60, 10, 50,
     ["Budget-friendly starter cover", "Day-care procedures covered",
      "Highest claim settlement ratio", "Cashless at 7,000+ hospitals"]),
    (2, "CareNest Secure", 700000, 8200, 36, 0, False, "Single private room", 60, 90, 20, 100,
     ["No co-payment at any age", "Single private room covered", "AYUSH treatment covered",
      "Free annual health check-up", "20% no-claim bonus per year"]),
    (2, "CareNest Platinum", 2500000, 18000, 24, 0, False, "No limit", 90, 180, 50, 100,
     ["No room rent limit", "No co-payment", "Pre-existing diseases covered after 24 months",
      "Worldwide emergency cover", "50% no-claim bonus per year", "Maternity cover after 24 months"]),
    (3, "Lifeline Saver", 400000, 4500, 48, 20, True, "1% of sum insured per day", 30, 60, 10, 50,
     ["Low premium for young individuals", "Day-care procedures covered",
      "Ambulance up to Rs 1,500 per claim", "10% no-claim bonus per year"]),
    (3, "Lifeline Balanced", 1000000, 9200, 36, 10, False, "Single private room", 60, 90, 20, 100,
     ["Single private room covered", "AYUSH treatment covered", "Restore benefit once a year",
      "20% no-claim bonus per year"]),
    (3, "Lifeline Premier", 2000000, 15200, 24, 0, False, "No limit", 90, 180, 50, 100,
     ["No room rent limit", "No co-payment", "Pre-existing diseases covered after 24 months",
      "Domiciliary treatment covered", "Annual health check-up for all members"]),
]


def rupees(n: int) -> str:
    return f"Rs {n:,}"


def policy_text(insurer: str, name: str, si: int, waiting: int, copay: int, seniors_only: bool,
                room: str, pre: int, post: int, ncb: int, ncb_max: int) -> str:
    if room == "No limit":
        room_clause = ("There is no limit on room rent. The insured person may choose any room category, "
                       "including a suite, and all associated charges are payable in full.")
    elif room == "Single private room":
        room_clause = ("Room rent is covered up to a standard single private air-conditioned room. If a higher "
                       "category is chosen, all associated medical expenses are reduced in the same proportion "
                       "as the room rent exceeds the eligible room, except for medicines and consumables.")
    else:
        room_clause = (f"Room rent is limited to 1% of the sum insured per day ({rupees(si // 100)} per day) and "
                       f"ICU charges to 2% of the sum insured per day ({rupees(si // 50)} per day). If a costlier "
                       "room is chosen, associated medical expenses are reduced proportionately.")
    if copay == 0:
        copay_clause = "No co-payment applies. Admissible claims are paid in full up to the sum insured, at any age."
    elif seniors_only:
        copay_clause = (f"A co-payment of {copay}% applies to every admissible claim for an insured person aged 60 "
                        "years or above at the time of admission. Members below 60 have no co-payment.")
    else:
        copay_clause = (f"A co-payment of {copay}% applies to every admissible claim, for all insured persons "
                        "regardless of age. The insurer pays the remaining amount up to the sum insured.")
    ayush = ("AYUSH (Ayurveda, Yoga, Unani, Siddha, Homeopathy) in-patient treatment at a government-recognised "
             "hospital is covered up to the sum insured." if room != "1% of sum insured per day" else
             f"AYUSH in-patient treatment at a government-recognised hospital is covered up to "
             f"{rupees(min(si // 10, 50000))} per policy year.")
    return f"""{name} - Policy Wording ({insurer})

1. Coverage. This policy pays for in-patient hospitalisation of at least 24 hours for illness or injury, up to a sum insured of {rupees(si)} per policy year on a floater basis for all insured members. Covered expenses include room, nursing, surgeon and doctor fees, anaesthesia, medicines, diagnostics and ICU charges.

2. Waiting periods. Claims arising in the first 30 days are not covered, except for accidents. Pre-existing diseases declared at proposal are covered only after {waiting} months of continuous coverage. Specified illnesses such as cataract, hernia, joint replacement and kidney stones have a 24-month waiting period.

3. Room rent. {room_clause}

4. Co-payment. {copay_clause}

5. Pre and post hospitalisation. Medical expenses incurred up to {pre} days before admission and up to {post} days after discharge are covered, provided they relate to the same illness for which the hospitalisation claim is admissible.

6. Day-care and AYUSH. Listed day-care procedures that need less than 24 hours of hospitalisation, such as chemotherapy, dialysis and cataract surgery, are covered up to the sum insured. {ayush}

7. Exclusions. The policy does not cover cosmetic or aesthetic treatment, obesity treatment, injuries from self-harm or substance abuse, infertility treatment, experimental treatments, dental care unless caused by an accident, spectacles and hearing aids, and any expenses for diagnosis only without active treatment.

8. No-claim bonus. For every claim-free policy year, the sum insured increases by {ncb}% of the base sum insured, up to a maximum of {ncb_max}%. If a claim is made, the bonus is reduced by the same rate in the following year, but never below the base sum insured.

9. Claim process. For cashless treatment, show the health card at a network hospital, which will seek pre-authorisation from us; planned admissions must be intimated 48 hours in advance and emergencies within 24 hours of admission. For reimbursement, submit the claim form, discharge summary, bills and reports within 30 days of discharge. Approved claims are settled within 30 days of receiving all documents."""


def seed() -> None:
    with SessionLocal() as db:
        if db.scalar(select(Insurer.id).limit(1)) is not None:
            return
        insurers = [Insurer(name=n, claim_settlement_ratio=r) for n, r in INSURERS]
        db.add_all(insurers)
        db.flush()
        for i, name, si, base, waiting, copay, seniors, room, pre, post, ncb, ncb_max, features in PLANS:
            db.add(Plan(insurer_id=insurers[i].id, name=name, sum_insured=si, base_premium=base,
                        features=features, waiting_period_months=waiting, copay_percent=copay,
                        room_rent_limit=room,
                        policy_text=policy_text(insurers[i].name, name, si, waiting, copay, seniors,
                                                room, pre, post, ncb, ncb_max)))
        db.commit()
