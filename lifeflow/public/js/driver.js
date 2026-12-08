const TAB_DRIVER_USER_KEY = 'lifeflow_tab_driver_user';
const DRIVER_USER_KEY = 'lifeflow_driver_user';

function getActiveTabDriver() {
    const sources = [
        sessionStorage.getItem(TAB_DRIVER_USER_KEY),
        localStorage.getItem(DRIVER_USER_KEY),
        localStorage.getItem('lifeflowUser'),
        localStorage.getItem('lifeflow_user')
    ];

    for (const raw of sources) {
        if (!raw) continue;
        try {
            const parsed = JSON.parse(raw);
            const u = parsed && parsed.user ? parsed.user : parsed;
            if (u && (u.fullName || u.email || u.phoneNumber)) {
                if (!sessionStorage.getItem(TAB_DRIVER_USER_KEY)) {
                    sessionStorage.setItem(TAB_DRIVER_USER_KEY, JSON.stringify(u));
                }
                return u;
            }
        } catch (_) {}
    }
    return null;
}

document.addEventListener('DOMContentLoaded', () => {
    loadDispatches();
});

// Helper function to calculate distance in km using Haversine formula
function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Radius of the Earth in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a = 
        Math.sin(dLat/2) * Math.sin(dLat/2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * 
        Math.sin(dLon/2) * Math.sin(dLon/2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    return (R * c).toFixed(1); // returns distance in km rounded to 1 decimal place
}

async function loadDispatches() {
    const listContainer = document.getElementById('dispatchList');
    if (!listContainer) return;
    listContainer.innerHTML = `<p class="text-gray-500 text-center py-10">Fetching live dispatches...</p>`;

    try {
        const [reqRes, hospRes] = await Promise.all([
            fetch('/api/requests'),
            fetch('/api/hospitals')
        ]);
        const requests = await reqRes.json();
        const hospitals = await hospRes.json();

        if (requests.length === 0) {
            listContainer.innerHTML = `
                <div class="bg-white p-8 rounded-xl card-shadow border border-gray-200 text-center">
                    <p class="text-gray-500">No active emergency dispatches found right now.</p>
                </div>
            `;
            return;
        }

        listContainer.innerHTML = '';

        requests.forEach((req) => {
            let badgeColor = "bg-red-100 text-red-800 border-red-200";
            if (req.priorityScore < 6) {
                badgeColor = "bg-yellow-100 text-yellow-800 border-yellow-200";
            }

            // Calculate distance for each hospital from the patient's location and sort by closest distance
            const hospitalsWithDistance = hospitals.map(h => {
                const dist = calculateDistance(req.location.lat, req.location.lng, h.location.lat, h.location.lng);
                return { ...h, distance: parseFloat(dist) };
            }).sort((a, b) => a.distance - b.distance);

            // Build hospital dropdown options with distance and bed counts
            let hospitalOptions = `<option value="">-- Select Destination Hospital (Sorted by Proximity) --</option>`;
            hospitalsWithDistance.forEach(h => {
                hospitalOptions += `<option value="${h.name}">${h.name} — 📍 ${h.distance} km away (${h.availableBeds} beds)</option>`;
            });

            const card = document.createElement('div');
            card.className = "bg-white p-6 rounded-xl card-shadow border border-gray-200 space-y-4";
            
            let actionSection = '';

            if (req.status === 'Pending') {
                actionSection = `
                    <button onclick="claimEmergency('${req._id}')" class="bg-red-600 hover:bg-red-700 text-white font-bold px-4 py-2.5 rounded-lg text-sm transition shadow">
                        🚨 Claim Emergency (En Route to Patient)
                    </button>
                `;
            } else if (req.status === 'Claimed') {
                actionSection = `
                    <div class="bg-yellow-50 p-4 rounded-lg border border-yellow-200 space-y-3">
                        <p class="text-xs text-yellow-800 font-bold">Claimed by: ${req.claimedByDriver || 'You'} — Navigate to Patient First!</p>
                        <div class="flex flex-col sm:flex-row gap-2">
                            <a href="https://www.google.com/maps/search/?api=1&query=${req.location.lat},${req.location.lng}" target="_blank" 
                               class="bg-blue-600 hover:bg-blue-700 text-white text-center font-bold px-3 py-2 rounded-lg text-sm transition shadow">
                                🗺️ Navigate to Patient Address
                            </a>
                        </div>
                        <div class="pt-2 border-t border-yellow-200 flex flex-col sm:flex-row gap-2 items-center">
                            <select id="hospital-select-${req._id}" class="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm bg-white">
                                ${hospitalOptions}
                            </select>
                            <button onclick="selectHospital('${req._id}')" class="w-full sm:w-auto bg-green-600 hover:bg-green-700 text-white font-bold px-4 py-2 rounded-lg text-sm transition shadow whitespace-nowrap">
                                Confirm & Route to Hospital
                            </button>
                        </div>
                    </div>
                `;
            } else {
                actionSection = `
                    <div class="bg-green-50 p-4 rounded-lg border border-green-200">
                        <p class="text-xs text-green-800 font-bold">✅ Assigned Hospital: ${req.assignedHospital}</p>
                        <a href="https://www.google.com/maps/search/?api=1&query=${req.location.lat},${req.location.lng}" target="_blank" 
                           class="inline-block mt-2 bg-blue-600 hover:bg-blue-700 text-white font-bold px-3 py-2 rounded-lg text-sm transition shadow">
                            🗺️ Open Maps Route
                        </a>
                    </div>
                `;
            }

            card.innerHTML = `
                <div class="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                    <div class="space-y-1">
                        <div class="flex items-center space-x-3">
                            <span class="text-lg font-bold text-gray-900">${req.patientName}</span>
                            <span class="text-xs px-2.5 py-1 rounded-full font-bold border ${badgeColor}">
                                Priority: ${req.priorityScore}/10
                            </span>
                            <span class="text-xs bg-gray-100 text-gray-700 px-2.5 py-1 rounded-full font-medium">
                                ${req.emergencyType || 'General Emergency'}
                            </span>
                            <span class="text-xs bg-indigo-50 text-indigo-700 px-2.5 py-1 rounded-bold">
                                Status: ${req.status}
                            </span>
                        </div>
                        <p class="text-sm text-gray-700"><strong>📞 Phone:</strong> <a href="tel:${req.phoneNumber}" class="text-red-600 font-bold underline">${req.phoneNumber || 'N/A'}</a></p>
                        <p class="text-sm text-gray-600"><strong>Symptoms:</strong> ${req.symptoms}</p>
                        <p class="text-sm text-blue-700"><strong>📍 Pickup Address:</strong> ${req.address || 'Address not specified'}</p>
                    </div>
                </div>
                <div class="pt-2 border-t border-gray-100">
                    ${actionSection}
                </div>
            `;
            listContainer.appendChild(card);
        });

    } catch (err) {
        listContainer.innerHTML = `<p class="text-red-500 text-center py-10">Error loading dispatches: ${err.message}</p>`;
    }
}

async function claimEmergency(id) {
    const activeDriver = getActiveTabDriver();
    const driverName = activeDriver?.fullName || "Ambulance Unit #1";

    try {
        const response = await fetch(`/api/requests/${id}/claim`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                driverName,
                driverPhone: activeDriver?.phoneNumber,
                vehicleNumber: activeDriver?.vehicleNumber
            })
        });
        const data = await response.json();
        if (response.ok) {
            loadDispatches();
        } else {
            alert(data.error);
        }
    } catch (err) {
        alert("Error claiming emergency: " + err.message);
    }
}

async function selectHospital(id) {
    const selectElem = document.getElementById(`hospital-select-${id}`);
    const hospitalName = selectElem.value;

    if (!hospitalName) {
        alert("Please select a destination hospital first!");
        return;
    }

    try {
        const response = await fetch(`/api/requests/${id}/select-hospital`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ hospitalName })
        });
        const data = await response.json();
        if (response.ok) {
            alert("Hospital selected! Notification sent to admin portal.");
            loadDispatches();
        } else {
            alert(data.error);
        }
    } catch (err) {
        alert("Error assigning hospital: " + err.message);
    }
}