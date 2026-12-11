"""Seed Setu Sante tables (ss_*) through the Supabase REST API.

Run:  python db/seed/seed.py        (reads backend/.env and frontend/.env.local)
Safe to re-run: catalogue and shops are upserted by slug; seeded stock, searches,
requests and sales are replaced.
"""
import json, os, random, sys, urllib.request, urllib.error, math
from datetime import datetime, timedelta, timezone

sys.path.insert(0, os.path.dirname(__file__))
from catalog import CATALOG, SHOP_RANGE  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
env = {}
for line in open(os.path.join(ROOT, "backend", ".env"), encoding="utf-8"):
    line = line.strip()
    if line and not line.startswith("#") and "=" in line:
        k, v = line.split("=", 1)
        env[k.strip()] = v.strip().strip('"').strip("'")
for line in open(os.path.join(ROOT, "frontend", ".env.local"), encoding="utf-8"):
    if "=" in line:
        k, v = line.strip().split("=", 1)
        env[k] = v
URL = env["SUPABASE_URL"].rstrip("/") + "/rest/v1"
KEY = env["SUPABASE_ANON_KEY"]        # anon key + server secret header (see db/003_setu_server_access.sql)
SERVER = env["SS_SERVER_KEY"]


def rest(method, path, body=None, prefer=None):
    req = urllib.request.Request(URL + path, method=method,
                                 data=None if body is None else json.dumps(body).encode())
    req.add_header("apikey", KEY)
    req.add_header("Authorization", "Bearer " + KEY)
    req.add_header("Content-Type", "application/json")
    req.add_header("x-ss-key", SERVER)
    if prefer:
        req.add_header("Prefer", prefer)
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            txt = r.read().decode()
            return json.loads(txt) if txt else None
    except urllib.error.HTTPError as e:
        raise SystemExit(f"{method} {path} -> {e.code}: {e.read().decode()[:500]}")


rnd = random.Random(42)
now = datetime.now(timezone.utc)
iso = lambda d: d.isoformat()

# ------------------------------------------------------------------ catalogue
items = [dict(slug=s, name=n, name_kn=kn, aliases=[a.lower() for a in al], category=c, unit=u, hsn=h,
              gst_rate=g, mrp=m, icon=ic) for (s, n, kn, al, c, u, h, g, m, ic) in CATALOG]
res = rest("POST", "/ss_items?on_conflict=slug", items, "resolution=merge-duplicates,return=representation")
ITEM = {r["slug"]: r for r in res}
print("items", len(ITEM))

# ------------------------------------------------------------------ shops
# Real places: Kallahalli 13.29578,77.14246 / Kyatasandra 13.31369,77.14623 / SIT 13.3285,77.1266 / Tumakuru 13.34008,77.10062
SHOPS = [
    # ring 1: Kallahalli (the customer's own village)
    dict(slug="ramu-kirana", name="Sri Ramu Kirana Store", name_kn="ಶ್ರೀ ರಾಮು ಕಿರಾಣಿ ಅಂಗಡಿ", category="kirana", owner_name="Ramu",
         landmark="Next to Kallahalli bus stop", landmark_kn="ಕಲ್ಲಹಳ್ಳಿ ಬಸ್ ನಿಲ್ದಾಣದ ಪಕ್ಕ", village="Kallahalli",
         lat=13.29612, lng=77.14281, gst_mode="none", is_demo=True),
    dict(slug="lakshmi-general", name="Lakshmi General Store", name_kn="ಲಕ್ಷ್ಮೀ ಜನರಲ್ ಸ್ಟೋರ್", category="general", owner_name="Lakshmamma",
         landmark="Opposite the Anjaneya temple", landmark_kn="ಆಂಜನೇಯ ದೇವಸ್ಥಾನದ ಎದುರು", village="Kallahalli",
         lat=13.29531, lng=77.14196, gst_mode="none", is_demo=True),
    dict(slug="kallahalli-agro", name="Kallahalli Raitha Agro Kendra", name_kn="ಕಲ್ಲಹಳ್ಳಿ ರೈತ ಆಗ್ರೋ ಕೇಂದ್ರ", category="agri", owner_name="Shivanna",
         landmark="Near the milk dairy", landmark_kn="ಹಾಲಿನ ಡೈರಿ ಹತ್ತಿರ", village="Kallahalli",
         lat=13.29688, lng=77.14362, gst_mode="composition", is_demo=True),
    # ring 2: Kyatasandra and around SIT
    dict(slug="basava-kirana", name="Basava Kirana & Provisions", name_kn="ಬಸವ ಕಿರಾಣಿ", category="kirana", owner_name="Basavaraju",
         landmark="Kyatasandra circle, beside the bakery", landmark_kn="ಕ್ಯಾತಸಂದ್ರ ವೃತ್ತ, ಬೇಕರಿ ಪಕ್ಕ", village="Kyatasandra",
         lat=13.31402, lng=77.14701, gst_mode="none", is_demo=True),
    dict(slug="ganesh-hardware", name="Sri Ganesh Hardware & Electricals", name_kn="ಶ್ರೀ ಗಣೇಶ ಹಾರ್ಡ್‌ವೇರ್", category="hardware", owner_name="Ganesh",
         landmark="Kyatasandra, on the NH 48 service road", landmark_kn="ಕ್ಯಾತಸಂದ್ರ, ರಾಷ್ಟ್ರೀಯ ಹೆದ್ದಾರಿ ಸರ್ವೀಸ್ ರಸ್ತೆ", village="Kyatasandra",
         lat=13.31318, lng=77.14552, gst_mode="regular", gstin="29AAAAA0000A1Z5", is_demo=True),
    dict(slug="annapoorna-medicals", name="Annapoorna Medicals", name_kn="ಅನ್ನಪೂರ್ಣ ಮೆಡಿಕಲ್ಸ್", category="medical", owner_name="Prakash",
         landmark="Kyatasandra, near the primary health centre", landmark_kn="ಕ್ಯಾತಸಂದ್ರ, ಪ್ರಾಥಮಿಕ ಆರೋಗ್ಯ ಕೇಂದ್ರದ ಹತ್ತಿರ", village="Kyatasandra",
         lat=13.31449, lng=77.14588, gst_mode="regular", gstin="29BBBBB0000B1Z5", is_demo=True),
    dict(slug="sankranthi", name="Sankranthi Supermarket", name_kn="ಸಂಕ್ರಾಂತಿ", category="general",
         landmark="South of SIT campus", landmark_kn="ಎಸ್‌ಐಟಿ ಕ್ಯಾಂಪಸ್ ದಕ್ಷಿಣ", village="Tumakuru",
         lat=13.31878, lng=77.12757, gst_mode="regular", osm_id="way/414060340"),
    # ring 3: Tumakuru town
    dict(slug="adishwar", name="Adishwar Electricals", name_kn="ಅದಿಶ್ವರ್", category="electrical",
         landmark="Near SIT, towards B.H. Road", landmark_kn="ಎಸ್‌ಐಟಿ ಹತ್ತಿರ, ಬಿ.ಎಚ್. ರಸ್ತೆ ಕಡೆ", village="Tumakuru",
         lat=13.33664, lng=77.11928, gst_mode="regular", osm_id="way/414061053"),
    dict(slug="padmashre-medicals", name="Padmashre Medicals", name_kn="ಪದ್ಮಶ್ರೀ ಔಷದಿ ಅಂಗಡಿ", category="medical",
         landmark="Tumakuru town", landmark_kn="ತುಮಕೂರು ಪಟ್ಟಣ", village="Tumakuru",
         lat=13.33928, lng=77.10402, gst_mode="regular", osm_id="node/1039027121"),
    dict(slug="maruthi-home-needs", name="Maruthi Home Needs", name_kn="ಮಾರುತಿ ಹೋಮ್ ನೀಡ್ಸ್", category="kirana",
         landmark="Tumakuru, west side", landmark_kn="ತುಮಕೂರು ಪಶ್ಚಿಮ ಭಾಗ", village="Tumakuru",
         lat=13.31977, lng=77.09450, gst_mode="composition", osm_id="node/11360306586"),
    dict(slug="mandipete-hardware", name="Mandipete Hardware Mart", name_kn="ಮಂಡಿಪೇಟೆ ಹಾರ್ಡ್‌ವೇರ್ ಮಾರ್ಟ್", category="hardware", owner_name="Irfan",
         landmark="Mandipete main road, Tumakuru", landmark_kn="ಮಂಡಿಪೇಟೆ ಮುಖ್ಯ ರಸ್ತೆ, ತುಮಕೂರು", village="Tumakuru",
         lat=13.34195, lng=77.10088, gst_mode="regular", gstin="29CCCCC0000C1Z5", is_demo=True),
    dict(slug="raitha-mitra", name="Raitha Mitra Agro Centre", name_kn="ರೈತ ಮಿತ್ರ ಆಗ್ರೋ ಸೆಂಟರ್", category="agri", owner_name="Nagaraj",
         landmark="APMC yard gate, Tumakuru", landmark_kn="ಎಪಿಎಂಸಿ ಯಾರ್ಡ್ ಗೇಟ್, ತುಮಕೂರು", village="Tumakuru",
         lat=13.33452, lng=77.09611, gst_mode="regular", gstin="29DDDDD0000D1Z5", is_demo=True),
    dict(slug="janata-medicals", name="Janata Medicals", name_kn="ಜನತಾ ಮೆಡಿಕಲ್ಸ್", category="medical", owner_name="Suresh",
         landmark="Near Tumakuru bus stand", landmark_kn="ತುಮಕೂರು ಬಸ್ ನಿಲ್ದಾಣದ ಹತ್ತಿರ", village="Tumakuru",
         lat=13.34037, lng=77.10153, gst_mode="regular", gstin="29EEEEE0000E1Z5", is_demo=True),
    dict(slug="vinayaka-electricals", name="Vinayaka Electricals", name_kn="ವಿನಾಯಕ ಎಲೆಕ್ಟ್ರಿಕಲ್ಸ್", category="electrical", owner_name="Ravi",
         landmark="B.H. Road, near Batawadi circle", landmark_kn="ಬಿ.ಎಚ್. ರಸ್ತೆ, ಬಟವಾಡಿ ವೃತ್ತದ ಹತ್ತಿರ", village="Tumakuru",
         lat=13.33012, lng=77.11468, gst_mode="regular", gstin="29FFFFF0000F1Z5", is_demo=True),
]
for s in SHOPS:
    s.setdefault("gstin", None); s.setdefault("osm_id", None); s.setdefault("owner_name", None); s.setdefault("is_demo", False)
res = rest("POST", "/ss_shops?on_conflict=slug", SHOPS, "resolution=merge-duplicates,return=representation")
SHOP = {r["slug"]: r for r in res}
print("shops", len(SHOP))
shop_ids = ",".join(r["id"] for r in res)

# ------------------------------------------------------------------ stock
NEVER = {"mosquito-coil"}                      # nobody has it: drives the "ask nearby shops" story
MISSING = {"ramu-kirana": {"paneer", "chocolate", "razor"}, "lakshmi-general": {"bread"}}
QTY = {"kg": (5, 60), "g": (500, 5000), "pkt": (10, 80), "pc": (5, 60), "l": (5, 30), "ml": (1000, 8000),
       "m": (50, 300), "ft": (60, 400), "bag": (5, 40), "strip": (10, 50), "bottle": (4, 24), "roll": (5, 30), "box": (2, 10)}
rest("DELETE", f"/ss_stock_events?shop_id=in.({shop_ids})")
rest("DELETE", f"/ss_stock?shop_id=in.({shop_ids})")
stock, events = [], []
for s in SHOPS:
    sh = SHOP[s["slug"]]
    rng = SHOP_RANGE[s["category"]]
    keep = 0.9 if s["category"] in ("kirana", "general") else 0.85
    for it in items:
        if it["category"] not in rng or it["slug"] in NEVER or it["slug"] in MISSING.get(s["slug"], set()):
            continue
        if s["category"] == "hardware" and it["category"] == "electrical" and rnd.random() < 0.4:
            continue
        if rnd.random() > keep:
            continue
        lo, hi = QTY.get(it["unit"], (5, 40))
        q = rnd.randint(lo, hi)
        price = round(float(it["mrp"]) * rnd.choice([1, 1, 1, 0.97, 0.95]), 2 if it["mrp"] < 2 else 0)
        age_h = rnd.choice([1, 2, 3, 5, 8, 20, 30, 50, 70])
        if s["slug"] in ("lakshmi-general", "basava-kirana") and rnd.random() < 0.08:
            age_h = 24 * 20   # stale: gets flagged by the stock check
        ts = iso(now - timedelta(hours=age_h, minutes=rnd.randint(0, 59)))
        stock.append(dict(shop_id=sh["id"], item_id=ITEM[it["slug"]]["id"], qty=q, price=price, source="seed", updated_at=ts))
        events.append(dict(shop_id=sh["id"], item_id=ITEM[it["slug"]]["id"], delta=q, source="seed", created_at=ts))
rest("POST", "/ss_stock", stock, "return=minimal")
rest("POST", "/ss_stock_events", events, "return=minimal")
print("stock rows", len(stock))

# ------------------------------------------------------------------ demand history (searches + an open request)
rest("DELETE", "/ss_searches?device_id=like.seed-*")
members = rest("GET", "/ss_request_members?device_id=like.seed-*&select=request_id") or []
if members:
    rest("DELETE", "/ss_requests?id=in.(" + ",".join({m["request_id"] for m in members}) + ")")
CENTRES = [(13.29578, 77.14246), (13.31369, 77.14623), (13.3285, 77.1266)]
PLAN = [("mosquito-coil", 9, False), ("pvc-elbow", 4, True), ("paracetamol-650", 5, True), ("sugar", 6, True),
        ("urea", 3, True), ("milk", 7, True), ("tomato-seeds", 3, True), ("led-bulb-9w", 3, True), ("ors", 2, True)]
searches = []
for slug, n, found in PLAN:
    for k in range(n):
        c = rnd.choice(CENTRES[:2] if slug != "led-bulb-9w" else CENTRES)
        lat = c[0] + rnd.uniform(-0.006, 0.006); lng = c[1] + rnd.uniform(-0.006, 0.006)
        searches.append(dict(device_id=f"seed-{slug}-{k}", query=ITEM[slug]["name"].lower(), item_id=ITEM[slug]["id"],
                             lat=lat, lng=lng, found=found, shops_found=(rnd.randint(1, 4) if found else 0),
                             created_at=iso(now - timedelta(hours=rnd.randint(1, 140)))))
rest("POST", "/ss_searches", searches, "return=minimal")
req = rest("POST", "/ss_requests", dict(item_id=ITEM["mosquito-coil"]["id"], lat=13.29601, lng=77.14239, asks=6,
                                        created_at=iso(now - timedelta(days=2))), "return=representation")[0]
rest("POST", "/ss_request_members", [dict(request_id=req["id"], device_id=f"seed-ask-{k}") for k in range(6)], "return=minimal")
print("searches", len(searches), "request", req["id"])

# ------------------------------------------------------------------ a week of bills for Ramu (dashboard history)
ramu = SHOP["ramu-kirana"]
rest("DELETE", f"/ss_khata_entries?shop_id=eq.{ramu['id']}")
rest("DELETE", f"/ss_sales?shop_id=eq.{ramu['id']}")
rest("DELETE", f"/ss_customers?shop_id=eq.{ramu['id']}")
ramu_stock = [x for x in stock if x["shop_id"] == ramu["id"]]
item_by_id = {v["id"]: v for v in ITEM.values()}
custs = rest("POST", "/ss_customers", [dict(shop_id=ramu["id"], name=n, phone=None, balance=0) for n in
                                      ("Ravi", "Manjunath", "Geetha", "Siddappa", "Kavya")], "return=representation")
bal = {c["id"]: 0 for c in custs}
bill_no, sales_rows, line_rows, khata_rows = 0, [], [], []
for d in range(6, -1, -1):
    day = (now + timedelta(hours=5, minutes=30)).date() - timedelta(days=d)
    for b in range(rnd.randint(7, 13) if d else rnd.randint(3, 6)):
        bill_no += 1
        t = datetime(day.year, day.month, day.day, rnd.randint(7, 20), rnd.randint(0, 59), tzinfo=timezone(timedelta(hours=5, minutes=30)))
        if t > now:
            t = now - timedelta(minutes=rnd.randint(5, 120))
        sid = f"{rnd.getrandbits(128):032x}"
        sid = f"{sid[:8]}-{sid[8:12]}-4{sid[13:16]}-a{sid[17:20]}-{sid[20:32]}"
        mode = rnd.choice(["cash", "cash", "cash", "upi", "upi", "khata"])
        cust = rnd.choice(custs) if mode == "khata" else None
        total = 0
        for st in rnd.sample(ramu_stock, rnd.randint(1, 4)):
            it = item_by_id[st["item_id"]]
            unit = it["unit"]
            q = {"kg": rnd.choice([0.5, 1, 2]), "g": rnd.choice([100, 250, 500]), "l": 1, "ml": rnd.choice([200, 500])}.get(unit, rnd.randint(1, 3))
            amt = round(q * float(st["price"]), 2)
            total += amt
            line_rows.append(dict(sale_id=sid, item_id=it["id"], name=it["name"], qty=q, unit=unit, rate=st["price"],
                                  amount=amt, gst_rate=it["gst_rate"], taxable=amt, tax=0))
        sales_rows.append(dict(id=sid, shop_id=ramu["id"], bill_no=bill_no, customer_id=cust["id"] if cust else None,
                               customer_name=cust["name"] if cust else None, payment_mode=mode,
                               source=rnd.choice(["chit", "chit", "voice", "manual"]), doc_type="bill",
                               taxable=round(total, 2), total=round(total, 2), created_at=iso(t)))
        if cust:
            bal[cust["id"]] += round(total, 2)
            khata_rows.append(dict(shop_id=ramu["id"], customer_id=cust["id"], amount=round(total, 2),
                                   note=f"Bill #{bill_no}", sale_id=sid, created_at=iso(t)))
rest("POST", "/ss_sales", sales_rows, "return=minimal")
rest("POST", "/ss_sale_lines", line_rows, "return=minimal")
if khata_rows:
    rest("POST", "/ss_khata_entries", khata_rows, "return=minimal")
for cid, b in bal.items():
    paid = round(b * rnd.choice([0, 0.3, 0.5]), 0)
    if paid:
        rest("POST", "/ss_khata_entries", dict(shop_id=ramu["id"], customer_id=cid, amount=-paid, note="Paid (cash)"), "return=minimal")
    rest("PATCH", f"/ss_customers?id=eq.{cid}", dict(balance=round(b - paid, 2)), "return=minimal")
print("ramu bills", len(sales_rows))
print("done")
