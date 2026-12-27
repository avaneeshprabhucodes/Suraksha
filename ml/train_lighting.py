"""Street-lighting model. Labels are OSM `lit` tags; features come from the Suraksha dataset.
Usage: python train_lighting.py DATA_DIR bangalore.osm.pbf
Writes DATA_DIR/segment_lighting.csv.gz and metrics.json."""
import sys, json, numpy as np, pandas as pd, osmium
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from sklearn.model_selection import GroupKFold, cross_val_predict
from sklearn.metrics import roc_auc_score, balanced_accuracy_score, recall_score, accuracy_score

data, pbf = sys.argv[1:3]
class Lit(osmium.SimpleHandler):
    def __init__(s): super().__init__(); s.tags = {}
    def way(s, w):
        if "highway" in w.tags and "lit" in w.tags: s.tags[w.id] = w.tags["lit"]
osm = Lit(); osm.apply_file(pbf)
d = pd.read_csv(data + "/road_segments.csv.gz")
n = pd.read_csv(data + "/road_nodes.csv.gz").set_index("node_id")
d["lit"] = d.osm_way_id.map(osm.tags).map({"yes": 1, "24/7": 1, "automatic": 1, "limited": 0, "no": 0})
lat, lon = n.lat.reindex(d.from_node).values, n.lon.reindex(d.from_node).values
X = pd.get_dummies(d.road_type).join(d[["length_m", "places_150m", "transit_150m", "night_services_150m", "police_dist_m"]])
known = d.lit.notna().values
y = d.lit[known].astype(int).values
# 2 km blocks: neighbouring segments never sit in both train and test
g = ((lat // 0.018) * 100000 + lon // 0.018)[known]
m = make_pipeline(StandardScaler(), LogisticRegression(max_iter=5000, class_weight="balanced"))
p = cross_val_predict(m, X[known], y, groups=g, cv=GroupKFold(5), method="predict_proba")[:, 1]
h = (p >= .5).astype(int)
res = {"labelled_segments": int(known.sum()), "all_segments": len(d), "lit_share": float(y.mean()),
       "accuracy": accuracy_score(y, h), "always_say_lit_accuracy": float(y.mean()),
       "balanced_accuracy": balanced_accuracy_score(y, h), "roc_auc": roc_auc_score(y, p),
       "unlit_recall": recall_score(y, h, pos_label=0), "lit_recall": recall_score(y, h)}
res = {k: round(float(v), 3) if isinstance(v, float) else v for k, v in res.items()}
m.fit(X[known], y)
d["lit_prob"] = m.predict_proba(X)[:, 1].round(3)
d.loc[known, "lit_prob"] = y
d["lit_source"] = np.where(known, "osm", "model")
d[["lit_prob", "lit_source"]].to_csv(data + "/segment_lighting.csv.gz", index=False)
json.dump(res, open("metrics.json", "w"), indent=2); print(res)
