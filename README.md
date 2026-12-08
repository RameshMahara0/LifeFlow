# 🚑 LifeFlow — Real-Time Emergency Ambulance Dispatch & Hospital Coordination Platform

[![Live UI Preview](https://img.shields.io/badge/Live%20UI%20Preview-GitHub%20Pages-10B981?style=for-the-badge&logo=github)](https://rameshmahara0.github.io/LifeFlow/lifeflow/public/index.html)
[![Node.js](https://img.shields.io/badge/Node.js-Express.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![MongoDB](https://img.shields.io/badge/Database-MongoDB-47A248?style=for-the-badge&logo=mongodb&logoColor=white)](https://www.mongodb.com/)
[![OSRM](https://img.shields.io/badge/Routing-OSRM%20%2B%20OSM-blue?style=for-the-badge)](http://project-osrm.org/)

**LifeFlow** is a full-stack emergency response and hospital bed-coordination web platform built for **Basavanagudi, Bengaluru**. It connects **Citizens / Patients**, **Ambulance Drivers**, and **Hospital Command Staff** on a single real-time system to minimize emergency dispatch delays, eliminate bed-availability uncertainty, and streamline patient handover.

🔗 **Live Static UI Preview:** [Open LifeFlow UI](https://rameshmahara0.github.io/LifeFlow/lifeflow/public/index.html)  
*(Note: GitHub Pages previews the static frontend UI. Run `node server.js` locally for full MongoDB, Server-Sent Events, and API functionality.)*

---

## ✨ Key Features

### 🆘 Citizen / Patient Portal
* **One-Tap SOS & Address Geocoding:** Submit emergency requests with automatic GPS coordinates or text-to-coordinate geocoding via **OpenStreetMap Nominatim**.
* **Live Ambulance Tracking & ETA:** Receive real-time driver location updates, road distance, and arrival countdowns pushed automatically over **Server-Sent Events (SSE)**.
* **Two-Way Live Messenger:** Chat directly with the assigned ambulance responder with hospital summary filtering.

### 🚑 Ambulance Responder Mission Console
* **Race-Condition-Free Claiming:** Atomic MongoDB `findOneAndUpdate` locking guarantees two drivers can never claim the same emergency simultaneously.
* **Smart OSRM Road Routing & 25m Stationary Anchor:** Calculates real driving distance and ETA via **OSRM** while anchoring ETA when stationary within `25 m` (Haversine geofence) to prevent API spam and ETA jitter.
* **25m Auto-Arrival Sync:** Automatically transitions mission status to `Arrived` and alerts the patient once the ambulance enters a `25 m` radius of the pickup point.
* **One-Click Turn-by-Turn Navigation:** Deep-links directly into **Google Maps** for both **Driver → Pickup** and **Pickup → Receiving Hospital** routes.

### 🏥 Hospital Command Workspace
* **Verified Staff Access:** Restricts hospital console access using official institutional email verification and one-time 5-digit cryptographic access codes.
* **Live Emergency & ICU Bed Inventory:** Manages real-time bed counts across 24/7 hospitals in Basavanagudi, Bengaluru.
* **Advance Patient Triage & Admission:** Receives incoming patient vitals, priority scores, and ETA signals before ambulance arrival.

---

## 🏗️ System Architecture & Core Algorithms

| Component / Layer | Technology / Algorithm | Purpose |
| :--- | :--- | :--- |
| **Backend Server** | Node.js, Express.js | RESTful APIs for SOS requests, status transitions, GPS sync, and hospital bed management |
| **Database & Concurrency** | MongoDB, Mongoose | Persistent storage (`Request`, `Hospital`, `User`) with atomic document locking (`findOneAndUpdate`) |
| **Priority Triage** | Custom **Max-Heap** (`O(log n)` insert, `O(1)` peek) | Ranks active emergencies by clinical `priorityScore` (1–10) so critical cases surface first |
| **Real-Time Streaming** | Server-Sent Events (`EventSource`) | Low-latency server-to-client push updates for GPS coordinates, status changes, and chat notes |
| **Road Routing & ETA** | OSRM (`router.project-osrm.org`) | Computes real road network distance and driving duration using Contraction Hierarchies |
| **Geofencing & Geocoding** | Haversine Formula + OSM Nominatim | 25m stationary ETA hold, 25m auto-arrival trigger, and address-to-coordinate resolution |
| **Frontend UI** | Vanilla HTML5, Tailwind CSS, JavaScript | Fast, responsive role-based interfaces for Patients, Drivers, Hospitals, and Admins |

---

## 📂 Project Structure

```text
LifeFlow/
├── lifeflow/
│   ├── models/
│   │   ├── Hospital.js          # Hospital profile & live Emergency/ICU bed schema
│   │   ├── Request.js           # SOS emergency request, GPS & status lifecycle schema
│   │   └── User.js              # Patient, Driver, Hospital Staff & Admin user schema
│   ├── public/
│   │   ├── index.html           # Landing portal
│   │   ├── patient.html         # Patient SOS submission dashboard
│   │   ├── patient-tracking.html# Live patient ambulance & ETA tracker
│   │   ├── driver.html          # Driver dispatch queue
│   │   ├── driver-mission.html  # Active mission console (GPS, OSRM ETA, Maps, Chat)
│   │   ├── hospital-workspace.html # Hospital bed & incoming patient command center
│   │   ├── admin.html           # System oversight dashboard
│   │   └── js/                  # Client-side controllers & real-time stream handlers
│   ├── seed.js                  # Seeds 24/7 Basavanagudi hospitals & sample data
│   ├── server.js                # Express server, Max-Heap queue, SSE & REST endpoints
│   └── package.json
└── README.md
