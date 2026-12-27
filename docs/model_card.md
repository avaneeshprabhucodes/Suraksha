# Model card: street-lighting estimate
**Predicts** whether a road segment is lit. It does not predict crime or safety.
**Data** Suraksha Bengaluru segments (OSM, about June 2025) joined to OSM `lit` tags from the same extract. 6,811 of 307,604 segments are labelled.
**Model** Logistic regression on road type, length, nearby places, transit, night services and police distance. 5-fold cross-validation grouped by 2 km blocks.

| Metric | Value |
|---|---|
| Accuracy | 0.718 |
| Accuracy of always answering "lit" | 0.938 |
| Balanced accuracy | 0.659 |
| ROC AUC | 0.746 |
| Unlit roads found | 0.592 |

**Use** Weak hint only (at most 5 points of 100) where OSM has no tag. Real tags count more (+8 lit, -15 unlit).
**Limits** Only 2% of segments are labelled and mappers do not tag roads at random, so accuracy elsewhere is unknown. Scores are hand-set rules; there is no incident data.
**Bias** Better-mapped neighbourhoods show more places and look safer. Area-level only; no personal or demographic features.
**To improve** Walk roads at night and record lit/unlit, especially unlit ones.
