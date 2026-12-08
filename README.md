cat << 'EOF' > README.md
# LifeFlow — Real-Time Emergency Dispatch & Hospital Coordination Platform

LifeFlow is a full-stack emergency response system designed for Basavanagudi, Bengaluru, connecting **Patients**, **Ambulance Drivers**, and **Hospital Staff** in real time.

## Key Features
- **Priority Triage Queue:** Orders incoming SOS emergencies by severity using a custom Max-Heap priority queue.
- **Race-Condition-Free Dispatch:** Uses atomic MongoDB updates so two drivers cannot claim the same emergency simultaneously.
- **Live GPS Tracking & Road ETA:** Streams device coordinates via Server-Sent Events (SSE), computes road distance and driving ETA via OSRM with a 25-meter stationary anchor, and triggers auto-arrival within 25 meters of pickup.
- **Hospital Bed & Admission Command:** Tracks live Emergency/ICU bed availability across 24/7 Basavanagudi hospitals with verified staff access and direct pickup-to-hospital routing.

## Tech Stack
- **Backend:** Node.js, Express.js, MongoDB, Mongoose, Server-Sent Events (SSE), Multer
- **Geospatial & Routing:** OSRM, OpenStreetMap Nominatim, Browser Geolocation API, Haversine Formula, Google Maps Deep Links
- **Frontend:** Vanilla HTML, Tailwind CSS, JavaScript

## Setup & Run
1. Install dependencies: `npm install`
2. Configure `.env` with your `MONGO_URI` and `PORT`
3. Start the server: `node server.js`
EOF
git add README.md
git commit -m "Add project README"
git push
