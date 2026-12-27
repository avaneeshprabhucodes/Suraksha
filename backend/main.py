"""Suraksha API. Run: DEV=1 DATA_DIR=../data uvicorn main:app --host 0.0.0.0"""
import os, re, json, time, math, html, base64, pathlib, sqlite3, secrets, hashlib, hmac, threading, functools
import httpx
from fastapi import FastAPI, Header, HTTPException, Request, Depends
from fastapi.responses import HTMLResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

E = os.environ.get
BASE, DEV, lock = E("BASE_URL", "http://localhost:8000"), E("DEV") == "1", threading.RLock()
db = sqlite3.connect(E("DB", "suraksha.db"), check_same_thread=False); db.row_factory = sqlite3.Row
db.executescript("""
create table if not exists users(id integer primary key, phone text unique, name text default '', pin text, token text);
create table if not exists otp(phone text primary key, code text, expires real, tries int, sent real);
create table if not exists contacts(id integer primary key, uid int, name text, phone text, ok int default 0, token text, unique(uid,phone));
create table if not exists alerts(id integer primary key, uid int, token text unique, silent int, started real, ended real);
create table if not exists pings(alert int, lat real, lon real, battery int, at real);
create table if not exists trips(id integer primary key, uid int, route text, off_since real, lat real, lon real, still_since real, asked real, done int default 0);
create table if not exists places(id integer primary key, uid int, name text, lat real, lon real, radius real, inside int);
create table if not exists reports(id integer primary key, category text, lat real, lon real, note text, at real, status text default 'pending', count int default 1);
create table if not exists push(uid int primary key, token text);
create table if not exists deliveries(sid text primary key, alert int, phone text, status text, at real);
""")

def q(sql, *a):
    with lock:
        cur = db.execute(sql, a); rows = cur.fetchall(); db.commit()
        return rows if cur.description else cur.lastrowid
def column(table, name, kind):
    if name not in [r[1] for r in db.execute(f"pragma table_info({table})")]: db.execute(f"alter table {table} add column {name} {kind}")
column("reports", "count", "int default 1")
column("trips", "off_limit", "int default 300"); column("trips", "off_secs", "int default 120"); column("trips", "still_secs", "int default 300")
h = lambda s: hashlib.sha256((E("SECRET", "dev-secret") + s).encode()).hexdigest()
def metres(a, b, c, d): return math.hypot((a - c) * 110540, (b - d) * 108500)

def sms(to, text, alert=None):
    """Sends one SMS. With an alert id, records its delivery status."""
    sid, ref, status = E("TWILIO_SID"), "dev-" + secrets.token_hex(8), "failed"
    if not sid:
        if DEV: print("SMS", to, text); status = "sent"
    else:
        data = {"To": to, "From": E("TWILIO_FROM"), "Body": text}
        if BASE.startswith("https"): data["StatusCallback"] = BASE + "/sms/status"
        try:
            r = httpx.post(f"https://api.twilio.com/2010-04-01/Accounts/{sid}/Messages.json", auth=(sid, E("TWILIO_TOKEN")), data=data, timeout=8)
            if r.is_success: ref, status = r.json()["sid"], "sent"
        except httpx.HTTPError: pass
    if alert: q("replace into deliveries values(?,?,?,?,?)", ref, alert, to, status, time.time())
    return status == "sent"
def push(phone, text, url):
    """Notifies a contact who also has the app."""
    for r in q("select p.token from push p join users u on u.id=p.uid where u.phone=?", phone):
        try: httpx.post("https://exp.host/--/api/v2/push/send", json={"to": r["token"], "title": "Suraksha", "body": text, "sound": "default", "priority": "high", "data": {"url": url}}, timeout=5)
        except httpx.HTTPError: pass
def tell(uid, text, url="", alert=None, send_sms=True):
    n = 0
    for c in q("select phone from contacts where uid=? and ok=1", uid):
        push(c["phone"], text, url)
        if send_sms: n += bool(sms(c["phone"], text, alert))
    return n

app = FastAPI(title="Suraksha")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])
def user(authorization: str = Header("")):
    r = q("select * from users where token=?", h(authorization.removeprefix("Bearer ")))
    if not r: raise HTTPException(401, "Sign in again")
    return r[0]

Phone = Field(pattern=r"^\+\d{10,15}$")
class Start(BaseModel): phone: str = Phone
class Verify(Start): code: str
class Me(BaseModel): name: str = Field("", max_length=40); pin: str | None = Field(None, pattern=r"^\d{4}$")
class Contact(BaseModel): name: str = Field(max_length=40); phone: str = Phone
class Point(BaseModel): lat: float = Field(ge=-90, le=90); lon: float = Field(ge=-180, le=180); battery: int | None = None
class Alert(BaseModel): silent: bool = False; lat: float | None = None; lon: float | None = None; battery: int | None = None; sms_sent: bool = False  # phone already texted
class End(BaseModel): pin: str = ""
class Trip(BaseModel):
    route: list[tuple[float, float]] = Field(min_length=2, max_length=5000)
    off_limit: int = Field(300, ge=100, le=2000); off_secs: int = Field(120, ge=30, le=900); still_secs: int = Field(300, ge=120, le=3600)
def off_route(b, route):
    """Metres to the nearest line segment, since junctions can be far apart."""
    def seg(p, r):
        px, py = (b.lon - p[1]) * 108500, (b.lat - p[0]) * 110540
        x, y = (r[1] - p[1]) * 108500, (r[0] - p[0]) * 110540
        k = max(0, min(1, (px * x + py * y) / (x * x + y * y or 1)))
        return math.hypot(px - k * x, py - k * y)
    return min(seg(p, r) for p, r in zip(route, route[1:]))
class Place(Point): name: str = Field(max_length=40); radius: float = Field(150, ge=50, le=2000)
class Report(Point): category: str = Field(max_length=30); note: str = Field("", max_length=500)

@app.post("/auth/start")
def start(b: Start):
    old = q("select sent from otp where phone=?", b.phone)
    if old and time.time() - old[0]["sent"] < 60: raise HTTPException(429, "Wait a minute")
    code = f"{secrets.randbelow(10**6):06}"
    q("replace into otp values(?,?,?,0,?)", b.phone, h(code), time.time() + 300, time.time())
    if not sms(b.phone, f"Suraksha code: {code}"): raise HTTPException(502, "SMS could not be sent")
    return {"dev_code": code} if DEV else {}
@app.post("/auth/verify")
def verify(b: Verify):
    with lock:
        r = q("select * from otp where phone=?", b.phone)
        if not r or r[0]["expires"] < time.time() or r[0]["tries"] >= 5: raise HTTPException(400, "Code expired")
        q("update otp set tries=tries+1 where phone=?", b.phone)
        if not hmac.compare_digest(r[0]["code"], h(b.code)): raise HTTPException(400, "Wrong code")
        token = secrets.token_urlsafe(32)
        q("delete from otp where phone=?", b.phone); q("insert or ignore into users(phone) values(?)", b.phone)
        q("update users set token=? where phone=?", h(token), b.phone)
    return {"token": token}
@app.put("/me")
def me(b: Me, u=Depends(user)):
    if u["pin"] and b.pin: raise HTTPException(409, "PIN already set")
    q("update users set name=?, pin=coalesce(?,pin) where id=?", b.name, h(b.pin) if b.pin else None, u["id"])
@app.delete("/me")
def erase(u=Depends(user)):
    q("delete from pings where alert in (select id from alerts where uid=?)", u["id"])
    q("delete from deliveries where alert in (select id from alerts where uid=?)", u["id"])
    for t in ("contacts", "alerts", "trips", "places", "push"): q(f"delete from {t} where uid=?", u["id"])
    q("delete from users where id=?", u["id"])

@app.post("/contacts")
def add_contact(b: Contact, u=Depends(user)):
    old = q("select ok from contacts where uid=? and phone=?", u["id"], b.phone)
    if old: return {"confirmed": bool(old[0]["ok"])}
    if len(q("select 1 from contacts where uid=?", u["id"])) >= 5: raise HTTPException(409, "5 contacts at most")
    t = secrets.token_urlsafe(16)
    q("insert into contacts(uid,name,phone,token) values(?,?,?,?)", u["id"], b.name, b.phone, t)
    sms(b.phone, f"{u['name'] or u['phone']} added you as an emergency contact. Agree: {BASE}/consent/{t}")
    return {"confirmed": False}
@app.get("/consent/{t}", response_class=HTMLResponse)
def consent_page(t: str): return '<form method=post><button style="font-size:2em">Yes, send me safety alerts</button></form>'
@app.post("/consent/{t}", response_class=HTMLResponse)
def consent(t: str):
    q("update contacts set ok=1 where token=?", t); return "Thank you."

def ping_row(aid, p): q("insert into pings values(?,?,?,?,?)", aid, p.lat, p.lon, getattr(p, "battery", None), time.time())
def raise_alert(u, b):
    old = q("select * from alerts where uid=? and ended is null", u["id"])
    if old: return {"id": old[0]["id"], "notified": None, "url": f"{BASE}/t/{old[0]['token']}"}
    t = secrets.token_urlsafe(24)
    aid = q("insert into alerts(uid,token,silent,started) values(?,?,?,?)", u["id"], t, int(b.silent), time.time())
    if b.lat is not None and b.lon is not None: ping_row(aid, b)
    url = f"{BASE}/t/{t}"
    n = tell(u["id"], f"SOS: {u['name'] or u['phone']} needs help. Live location: {url}", url, aid, not b.sms_sent)
    return {"id": aid, "notified": None if b.sms_sent else n, "url": url}
@app.post("/alerts")
def alert(b: Alert, u=Depends(user)): return raise_alert(u, b)
@app.post("/alerts/{aid}/ping")
def ping(aid: int, b: Point, u=Depends(user)):
    if not q("select 1 from alerts where id=? and uid=? and ended is null", aid, u["id"]): raise HTTPException(404)
    ping_row(aid, b)
@app.post("/alerts/{aid}/end")
def end(aid: int, b: End, u=Depends(user)):
    if u["pin"] and not hmac.compare_digest(u["pin"], h(b.pin)): raise HTTPException(403, "Wrong PIN")
    if q("select 1 from alerts where id=? and uid=? and ended is null", aid, u["id"]):
        q("update alerts set ended=? where id=?", time.time(), aid)
        tell(u["id"], f"{u['name'] or u['phone']} is safe. Alert cancelled.")
@app.get("/alerts/{aid}/status")
def status(aid: int, u=Depends(user)):
    if not q("select 1 from alerts where id=? and uid=?", aid, u["id"]): raise HTTPException(404)
    return [dict(r) for r in q("select phone,status,at from deliveries where alert=?", aid)]
@app.post("/sms/status")
async def sms_status(req: Request):
    form = dict(await req.form())
    signed = BASE + "/sms/status" + "".join(k + form[k] for k in sorted(form))
    want = base64.b64encode(hmac.new(E("TWILIO_TOKEN", "").encode(), signed.encode(), hashlib.sha1).digest()).decode()
    if not E("TWILIO_TOKEN") or not hmac.compare_digest(want, req.headers.get("x-twilio-signature", "")): raise HTTPException(403)
    q("update deliveries set status=?, at=? where sid=?", form.get("MessageStatus"), time.time(), form.get("MessageSid"))
class Push(BaseModel): token: str = Field(pattern=r"^Expo(nent)?PushToken\[.+\]$")
@app.post("/push")
def register_push(b: Push, u=Depends(user)):
    q("delete from push where token=?", b.token); q("replace into push values(?,?)", u["id"], b.token)

def live(t):
    a = q("select a.*, u.name from alerts a join users u on u.id=a.uid where a.token=?", t)
    if not a or a[0]["ended"] or time.time() - a[0]["started"] > 86400: raise HTTPException(404, "This link has expired")
    return a[0]
@app.get("/t/{t}/data")
def track_data(t: str):
    p = q("select lat,lon,battery,at from pings where alert=? order by at desc limit 200", live(t)["id"])
    return {"age": int(time.time() - p[0]["at"]) if p else None, "battery": p[0]["battery"] if p else None, "path": [[r["lat"], r["lon"]] for r in reversed(p)]}
@app.get("/t/{t}", response_class=HTMLResponse)
def track(t: str):
    name = html.escape(live(t)["name"] or "Your contact")
    return f"""<!doctype html><meta name=viewport content="width=device-width,initial-scale=1"><meta name=referrer content=origin>
<link rel=stylesheet href=https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.css><script src=https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/leaflet.js></script>
<h1 style="color:#e0242b">{name} needs help</h1><p id=s>Waiting for location</p><div id=m style="height:65vh"></div><p><a href="tel:112">Call 112</a></p>
<script>const m=L.map('m').setView([12.97,77.59],12);L.tileLayer('https://tile.openstreetmap.org/{{z}}/{{x}}/{{y}}.png',{{attribution:'&copy; OpenStreetMap contributors'}}).addTo(m);
let dot,line;async function go(){{const r=await fetch(location.pathname+'/data');if(!r.ok){{s.textContent='This alert has ended';return}}const d=await r.json(),p=d.path.at(-1);
if(p){{if(!dot){{dot=L.circleMarker(p,{{radius:9,color:'#e0242b'}}).addTo(m);line=L.polyline([]).addTo(m);m.setView(p,16)}}dot.setLatLng(p);line.setLatLngs(d.path);m.panTo(p);
s.textContent='Updated '+d.age+' s ago. Battery: '+(d.battery==null?'unknown':d.battery+'%')}}setTimeout(go,5000)}}go()</script>"""

@app.post("/trips")
def trip(b: Trip, u=Depends(user)):
    return {"id": q("insert into trips(uid,route,off_limit,off_secs,still_secs) values(?,?,?,?,?)", u["id"], json.dumps(b.route), b.off_limit, b.off_secs, b.still_secs)}
@app.post("/trips/{tid}/ping")
def trip_ping(tid: int, b: Point, u=Depends(user)):
    r = q("select * from trips where id=? and uid=? and done=0", tid, u["id"])
    if not r: raise HTTPException(404)
    t, now, route = r[0], time.time(), json.loads(r[0]["route"])
    if metres(b.lat, b.lon, *route[-1]) < 100:
        q("update trips set done=1 where id=?", tid); return {"state": "arrived"}
    away = off_route(b, route)
    off = away > t["off_limit"]
    off_since = (t["off_since"] or now) if off else None
    safe = any(metres(b.lat, b.lon, p["lat"], p["lon"]) <= p["radius"] for p in q("select * from places where uid=?", u["id"]))
    moved = t["lat"] is None or metres(b.lat, b.lon, t["lat"], t["lon"]) > 40
    lat, lon, still = (b.lat, b.lon, now) if moved else (t["lat"], t["lon"], t["still_since"])
    asked = t["asked"] or (now if (off_since and now - off_since > t["off_secs"]) or (now - still > t["still_secs"] and not safe) else None)
    q("update trips set off_since=?,lat=?,lon=?,still_since=?,asked=? where id=?", off_since, lat, lon, still, asked, tid)
    return {"state": "are_you_ok" if asked else "on_trip", "off_m": round(away)}
@app.post("/trips/{tid}/route")
def reroute(tid: int, b: Trip, u=Depends(user)):
    q("update trips set route=?, off_since=null where id=? and uid=? and asked is null and done=0", json.dumps(b.route), tid, u["id"])
@app.post("/trips/{tid}/end")
def trip_end(tid: int, u=Depends(user)):
    q("update trips set done=1 where id=? and uid=?", tid, u["id"])
@app.post("/trips/{tid}/ok")
def trip_ok(tid: int, u=Depends(user)):
    q("update trips set asked=null,off_since=null,still_since=? where id=? and uid=?", time.time(), tid, u["id"])

@app.post("/places")
def place(b: Place, u=Depends(user)):
    return {"id": q("insert into places(uid,name,lat,lon,radius) values(?,?,?,?,?)", u["id"], b.name, b.lat, b.lon, b.radius)}
@app.get("/places")
def places(u=Depends(user)): return [dict(p) for p in q("select id,name,lat,lon,radius from places where uid=?", u["id"])]
@app.delete("/places/{pid}")
def drop_place(pid: int, u=Depends(user)): q("delete from places where id=? and uid=?", pid, u["id"])
@app.post("/location")
def location(b: Point, u=Depends(user)):
    for p in q("select * from places where uid=?", u["id"]):
        inside = int(metres(b.lat, b.lon, p["lat"], p["lon"]) <= p["radius"])
        if p["inside"] is not None and inside != p["inside"]:
            tell(u["id"], f"{u['name'] or u['phone']} {'reached' if inside else 'left'} {p['name']}.")
        q("update places set inside=? where id=?", inside, p["id"])

seen = {}
SPAM = re.compile(r"https?://|www\.|\d{10}|(.)\1{7,}|\b(fuck|shit|bitch|bastard)\w*", re.I)
def spam(text): return bool(SPAM.search(text))
def weight(r): return min(r["count"], 5) * 0.5 ** ((time.time() - r["at"]) / (30 * 86400))  # halves every 30 days
def approved(): return q("select * from reports where status='approved' and at>?", time.time() - 180 * 86400)
@app.get("/heatmap")
def heatmap():
    cells = {}
    for r in approved():
        k = (round(r["lat"] / .003), round(r["lon"] / .003)); c = cells.setdefault(k, [0, 0]); c[0] += weight(r); c[1] += r["count"]
    return [{"lat": k[0] * .003, "lon": k[1] * .003, "weight": round(w, 2), "reports": n} for k, (w, n) in cells.items() if n >= 2]
@app.post("/reports")
def report(b: Report, req: Request):
    k = h(req.client.host)
    if time.time() - seen.get(k, 0) < 30: raise HTTPException(429, "Wait before reporting again")
    if spam(b.note): raise HTTPException(400, "Remove links, phone numbers or abusive words")
    seen[k] = time.time()
    lat, lon = round(b.lat, 3), round(b.lon, 3)
    dup = q("select id from reports where category=? and status!='rejected' and abs(lat-?)<.0012 and abs(lon-?)<.0012 and at>?", b.category, lat, lon, time.time() - 86400)
    if dup: q("update reports set count=count+1 where id=?", dup[0]["id"])
    else: q("insert into reports(category,lat,lon,note,at) values(?,?,?,?,?)", b.category, lat, lon, b.note, time.time())
@app.get("/reports")
def reports():
    return [dict(r) for r in q("select category,lat,lon,at from reports where status='approved' order by at desc limit 500")]
def admin(x_admin_key: str = Header("")):
    if not E("ADMIN_KEY") or not hmac.compare_digest(x_admin_key.encode(), E("ADMIN_KEY").encode()): raise HTTPException(403)
@app.get("/admin/reports", dependencies=[Depends(admin)])
def queue(): return [dict(r) for r in q("select * from reports where status='pending'")]
@app.get("/admin/stats", dependencies=[Depends(admin)])
def stats():
    count = lambda col: {r[0]: r[1] for r in q(f"select {col}, sum(count) from reports group by 1")}
    return {"by_category": count("category"), "by_status": count("status"), "by_hour_ist": count("cast(strftime('%H', at+19800, 'unixepoch') as int)")}
@app.post("/admin/merge/{keep}/{drop}", dependencies=[Depends(admin)])
def merge(keep: int, drop: int):
    with lock:
        d = q("select count from reports where id=?", drop)
        if keep == drop or not d or not q("select 1 from reports where id=?", keep): raise HTTPException(400)
        q("update reports set count=count+? where id=?", d[0]["count"], keep); q("delete from reports where id=?", drop)
@app.get("/admin", response_class=HTMLResponse)
def dashboard(): return (pathlib.Path(__file__).parent / "admin.html").read_text()
@app.post("/admin/reports/{rid}/{status}", dependencies=[Depends(admin)])
def moderate(rid: int, status: str):
    if status not in ("approved", "rejected"): raise HTTPException(400)
    q("update reports set status=? where id=?", status, rid)

@functools.cache
def graph():
    import pandas as pd, numpy as np
    d = E("DATA_DIR", "../data")
    n, s = pd.read_csv(d + "/road_nodes.csv.gz"), pd.read_csv(d + "/road_segments.csv.gz")
    ix = pd.Series(np.arange(len(n)), index=n.node_id)
    s["a"], s["b"] = ix[s.from_node].values, ix[s.to_node].values
    lf = d + "/segment_lighting.csv.gz"
    if os.path.exists(lf): s = s.join(pd.read_csv(lf))
    else: s["lit_prob"], s["lit_source"] = .5, "none"
    return n, s
@app.get("/routes")
def routes(lat1: float, lon1: float, lat2: float, lon2: float, when: str = "night"):
    import numpy as np, pandas as pd
    from scipy.sparse import csr_matrix
    from scipy.sparse.csgraph import dijkstra
    if when not in ("day", "evening", "night"): raise HTTPException(400)
    n, s = graph()
    def near(a, o):
        d = (n.lat - a) ** 2 + ((n.lon - o) * .974) ** 2
        if d.min() > 1e-4: raise HTTPException(400, "Outside the mapped area")
        return int(d.idxmin())
    a, b, out = near(lat1, lon1), near(lat2, lon2), []
    mla, mlo = n.lat.values[s.a], n.lon.values[s.a]
    penalty = np.zeros(len(s))
    for r in approved(): penalty += 10 * weight(r) * (np.hypot(mla - r["lat"], mlo - r["lon"]) < .0015)
    p, mapped = s.lit_prob.values, (s.lit_source == "osm").values
    light = 0 if when == "day" else np.where(mapped, np.where(p >= .5, 8, -15), (p - .5) * 10)
    score = (s["score_" + when] + light - np.minimum(penalty, 30)).clip(0, 100).values
    for kind, k in (("fastest", 0), ("balanced", 1), ("safest", 3)):
        e = pd.DataFrame({"a": np.minimum(s.a, s.b), "b": np.maximum(s.a, s.b), "c": s.length_m * (1 + k * (100 - score) / 100) + .01, "L": s.length_m, "s": score, "i": np.arange(len(s))})
        e = e.sort_values("c").drop_duplicates(["a", "b"])
        _, pred = dijkstra(csr_matrix((e.c, (e.a, e.b)), shape=(len(n),) * 2), directed=False, indices=a, return_predecessors=True)
        path = [b]
        while path[-1] != a: path.append(int(pred[path[-1]]))
        path.reverse()
        used = e.set_index(["a", "b"]).loc[[(min(x, y), max(x, y)) for x, y in zip(path, path[1:])]]
        total = used.L.sum()
        rows = used.i.values.astype(int); g = s.iloc[rows]; L = used.L.values
        share = lambda mask: float(L[np.asarray(mask)].sum() / total) if total else 0
        why = [f"{share(g.road_type.str.match('primary|secondary|tertiary|trunk')):.0%} on main roads",
               f"{share(g.places_150m >= 3):.0%} near shops or services"]
        if when != "day": why.append(f"{share(mapped[rows] & (p[rows] >= .5)):.0%} mapped as lit, {share(~mapped[rows]):.0%} lighting unknown")
        if share(penalty[rows] > 0): why.append(f"{share(penalty[rows] > 0):.0%} near recent reports")
        else: why.append("no recent reports on the way")
        out.append({"kind": kind, "km": round(total / 1000, 2), "minutes": round(total / 75),
                    "score": round((used.s * used.L).sum() / total) if total else None,
                    "path": [(n.lat[i], n.lon[i]) for i in path], "segment_scores": [round(v) for v in used.s], "why": why})
    return {"routes": out, "note": "Advisory scores from hand-set rules; unmapped lighting is a weak model guess. Map data (c) OpenStreetMap contributors."}

def sweep():
    while True:
        time.sleep(10)
        try:
            for t in q("select * from trips where done=0 and asked is not null and asked<?", time.time() - 60):
                q("update trips set done=1 where id=?", t["id"])
                raise_alert(q("select * from users where id=?", t["uid"])[0], Alert(lat=t["lat"], lon=t["lon"]))
            q("delete from pings where at<?", time.time() - 30 * 86400); q("delete from deliveries where at<?", time.time() - 30 * 86400)
        except Exception as ex: print("sweep", ex)
threading.Thread(target=sweep, daemon=True).start()
