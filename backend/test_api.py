import os; os.environ.update(DEV="1", DB=":memory:")
from fastapi.testclient import TestClient
import main
c = TestClient(main.app)
def test_sos():
    p = "+919900000001"
    code = c.post("/auth/start", json={"phone": p}).json()["dev_code"]
    a = {"Authorization": "Bearer " + c.post("/auth/verify", json={"phone": p, "code": code}).json()["token"]}
    c.post("/contacts", headers=a, json={"name": "M", "phone": "+919900000002"})
    main.q("update contacts set ok=1")
    r = c.post("/alerts", headers=a, json={"lat": 12.97, "lon": 77.59}).json()
    assert r["notified"] == 1
    t = main.q("select token from alerts")[0]["token"]
    assert c.get("/t/" + t).status_code == 200
    c.post(f"/alerts/{r['id']}/end", headers=a, json={})
    assert c.get("/t/" + t).status_code == 404
    assert c.get("/admin/reports").status_code == 403

def login(p):
    code = c.post("/auth/start", json={"phone": p}).json()["dev_code"]
    return {"Authorization": "Bearer " + c.post("/auth/verify", json={"phone": p, "code": code}).json()["token"]}
def test_features(monkeypatch):
    monkeypatch.setenv("ADMIN_KEY", "k"); k = {"x-admin-key": "k"}
    a = login("+919900000003")
    c.post("/contacts", headers=a, json={"name": "M", "phone": "+919900000004"}); main.q("update contacts set ok=1")
    r = c.post("/alerts", headers=a, json={"lat": 12.97, "lon": 77.59, "battery": 60}).json()
    assert c.get(f"/alerts/{r['id']}/status", headers=a).json()[0]["status"] == "sent"
    t = r["url"].rsplit("/", 1)[1]
    assert c.get(f"/t/{t}/data").json()["battery"] == 60 and "leaflet" in c.get(f"/t/{t}").text
    body = {"category": "Stalking", "lat": 12.97, "lon": 77.59}
    assert c.post("/reports", json=body | {"note": "see http://x.com"}).status_code == 400
    c.post("/reports", json=body); main.seen.clear(); c.post("/reports", json=body)
    q = c.get("/admin/reports", headers=k).json(); assert len(q) == 1 and q[0]["count"] == 2
    c.post(f"/admin/reports/{q[0]['id']}/approved", headers=k)
    assert c.get("/heatmap").json()[0]["reports"] == 2 and c.get("/admin").status_code == 200
    assert c.get("/admin/stats", headers=k).json()["by_status"] == {"approved": 2}
    assert c.delete("/me", headers=a).status_code == 200 and c.get("/places", headers=a).status_code == 401
def test_routes():
    r = c.get("/routes?lat1=12.9756&lon1=77.6068&lat2=12.9719&lon2=77.6412&when=night").json()["routes"]
    assert all(len(x["segment_scores"]) == len(x["path"]) - 1 and x["why"] for x in r)
