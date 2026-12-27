# Suraksha Bengaluru safety data
Area: lat 12.83-13.14, lon 77.45-77.78. Source: OpenStreetMap extract dated about June 2025,
from github.com/Kuladeep-97/projects-osm-cdc-bangalore. (c) OpenStreetMap contributors, ODbL.
Show this attribution in the app.

- police_stations.csv: OSM police features. phone_directory_unverified comes from your own
  file 05 on a unique name match. Verify before use; always offer 112.
- road_segments.csv.gz / road_nodes.csv.gz: walkable road network with features and scores.
- route.py: fastest / balanced / safest routes (ignores one-way rules, so walking only).

## Scores
score_day, score_evening, score_night are hand-set rules (see build.py), NOT measured or
learned safety. Do not train a model on them and report accuracy. Show them as "advisory".
Street lighting is not included in the data or the scores.
Counts depend on how completely OSM maps each neighbourhood.
