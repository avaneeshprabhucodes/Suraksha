# Backend
pip install -r requirements.txt
DEV=1 DATA_DIR=<folder with road csv.gz> ADMIN_KEY=... uvicorn main:app --host 0.0.0.0

Live use: unset DEV; set SECRET, BASE_URL (public https), TWILIO_SID, TWILIO_TOKEN, TWILIO_FROM.
App: EXPO_PUBLIC_API_URL=http://<laptop-ip>:8000
API docs: /docs

## New in this version
- Data: DATA_DIR=../data (includes segment_lighting.csv.gz). Retrain: python ml/train_lighting.py ../data bangalore.osm.pbf
- Admin dashboard: /admin (set ADMIN_KEY). Delivery receipts need a public https BASE_URL.
- Android: cd expo && npm install && npx expo run:android (not Expo Go).
- Push needs an EAS projectId and Firebase (FCM) credentials.
- With DEV=1 server SMS is only printed, not delivered.
