(function (global) {
    function distanceMeters(lat1, lng1, lat2, lng2) {
        const R = 6371000;
        const toRad = (d) => (d * Math.PI) / 180;
        const dLat = toRad(lat2 - lat1);
        const dLng = toRad(lng2 - lng1);
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) *
            Math.sin(dLng / 2) * Math.sin(dLng / 2);
        return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    }

    function computeBearingDeg(fromPt, toPt) {
        if (!fromPt || !toPt) return null;
        if (distanceMeters(fromPt.lat, fromPt.lng, toPt.lat, toPt.lng) < 0.5) return null;
        const toRad = (x) => (x * Math.PI) / 180;
        const toDeg = (x) => (x * 180) / Math.PI;
        const lat1 = toRad(fromPt.lat);
        const lat2 = toRad(toPt.lat);
        const dLng = toRad(toPt.lng - fromPt.lng);
        const y = Math.sin(dLng) * Math.cos(lat2);
        const x = Math.cos(lat1) * Math.sin(lat2) - Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
        return (toDeg(Math.atan2(y, x)) + 360) % 360;
    }

    function formatTurnInstruction(step) {
        if (!step || !step.maneuver) return { arrow: '⬆️', text: 'Continue on route', distText: '' };
        const type = step.maneuver.type || '';
        const mod = (step.maneuver.modifier || '').toLowerCase();
        const road = step.name ? ` onto ${step.name}` : '';
        const dist = step.distance >= 1000
            ? `${(step.distance / 1000).toFixed(1)} km`
            : `${Math.max(10, Math.round(step.distance / 10) * 10)} m`;

        if (type === 'arrive') return { arrow: '🏁', text: 'Arrive at destination', distText: dist };
        if (mod.includes('left')) return { arrow: '⬅️', text: `Turn left${road}`, distText: `in ${dist}` };
        if (mod.includes('right')) return { arrow: '➡️', text: `Turn right${road}`, distText: `in ${dist}` };
        if (mod.includes('uturn')) return { arrow: '↩️', text: `Make a U-turn${road}`, distText: `in ${dist}` };
        return { arrow: '⬆️', text: `Head straight${road}`, distText: `for ${dist}` };
    }

    function createLifeFlowMap(containerId, options = {}) {
        const role = options.role === 'driver' ? 'driver' : 'patient';
        const container = document.getElementById(containerId);
        if (!container || typeof L === 'undefined') return null;

        container.style.position = 'relative';
        container.style.overflow = 'hidden';

        const map = L.map(containerId, {
            scrollWheelZoom: true,
            dragging: true,
            touchZoom: true
        }).setView([12.9421, 77.5683], role === 'driver' ? 16 : 14);

        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap'
        }).addTo(map);

        // Driver-only top navigation banner (Turn Left / Turn Right / Distance)
        let navBanner = null;
        if (role === 'driver') {
            navBanner = document.createElement('div');
            navBanner.style.cssText =
                'position:absolute;top:12px;left:12px;right:54px;z-index:1000;background:#0f172a;color:#fff;' +
                'border-radius:14px;padding:10px 14px;display:flex;align-items:center;gap:12px;' +
                'box-shadow:0 10px 24px rgba(15,23,42,0.32);pointer-events:none;';
            navBanner.innerHTML = `
                <div id="${containerId}-navArrow" style="font-size:26px;line-height:1;">⬆️</div>
                <div style="min-width:0;flex:1;">
                    <div id="${containerId}-navDist" style="font-size:11px;font-weight:700;color:#38bdf8;text-transform:uppercase;">Calculating route...</div>
                    <div id="${containerId}-navText" style="font-size:14px;font-weight:800;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">Ready to navigate</div>
                </div>
            `;
            container.appendChild(navBanner);
        }

        let ambMarker = null;
        let destMarker = null;
        let routeLine = null;
        let currentAmbPt = null;
        let bearingDeg = 0;
        let animId = null;
        let lastRouteKey = '';
        let userDragged = false;

        map.on('dragstart zoomstart', () => { userDragged = true; });

        function buildVehicleIcon(label) {
            if (role === 'driver') {
                // Directional navigation puck for driver
                return L.divIcon({
                    className: '',
                    html: `
                        <div style="transform:translate(-50%,-50%) rotate(${Math.round(bearingDeg)}deg);transition:transform 0.2s linear;width:42px;height:42px;border-radius:9999px;background:#2563eb;border:3px solid #fff;box-shadow:0 6px 18px rgba(37,99,235,0.45);display:flex;align-items:center;justify-content:center;">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                                <path d="M12 2L19 20L12 16L5 20L12 2Z" fill="#ffffff"/>
                            </svg>
                        </div>
                    `,
                    iconSize: [0, 0],
                    iconAnchor: [0, 0]
                });
            }

            // Simple clean ambulance badge for patient/user
            return L.divIcon({
                className: '',
                html: `
                    <div style="transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;">
                        <div style="width:36px;height:36px;border-radius:9999px;background:#dc2626;color:#fff;border:3px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,0.28);display:flex;align-items:center;justify-content:center;font-size:16px;">
                            🚑
                        </div>
                        <span style="margin-top:2px;background:#0f172a;color:#fff;font-size:10px;font-weight:700;padding:1px 6px;border-radius:9999px;">
                            ${label || 'AMB'}
                        </span>
                    </div>
                `,
                iconSize: [0, 0],
                iconAnchor: [0, 0]
            });
        }

        function animateMarker(toPt, label) {
            if (animId) cancelAnimationFrame(animId);
            if (!currentAmbPt) {
                currentAmbPt = { ...toPt };
                ambMarker = L.marker([toPt.lat, toPt.lng], { icon: buildVehicleIcon(label), zIndexOffset: 600 }).addTo(map);
                return;
            }
            const fromPt = { ...currentAmbPt };
            const heading = computeBearingDeg(fromPt, toPt);
            if (heading !== null) bearingDeg = heading;

            const start = performance.now();
            const duration = 1200;
            function step(now) {
                const t = Math.min(1, (now - start) / duration);
                const ease = 1 - Math.pow(1 - t, 3);
                currentAmbPt = {
                    lat: fromPt.lat + (toPt.lat - fromPt.lat) * ease,
                    lng: fromPt.lng + (toPt.lng - fromPt.lng) * ease
                };
                ambMarker.setLatLng([currentAmbPt.lat, currentAmbPt.lng]);
                ambMarker.setIcon(buildVehicleIcon(label));
                if (t < 1) animId = requestAnimationFrame(step);
            }
            animId = requestAnimationFrame(step);
        }

        async function update({ ambPt, destPt, vehicleLabel = 'AMB', destLabel = 'Pickup', onRouteInfo }) {
            if (!destPt) return;

            if (!destMarker) {
                destMarker = L.circleMarker([destPt.lat, destPt.lng], {
                    radius: 9,
                    color: '#1d4ed8',
                    fillColor: '#2563eb',
                    fillOpacity: 0.95
                }).addTo(map).bindPopup(destLabel);
            } else {
                destMarker.setLatLng([destPt.lat, destPt.lng]);
            }

            if (!ambPt) return;
            animateMarker(ambPt, vehicleLabel);

            if (!userDragged) {
                if (role === 'driver') {
                    map.setView([ambPt.lat, ambPt.lng], 16, { animate: true });
                }
            }

            const key = `${ambPt.lat.toFixed(4)},${ambPt.lng.toFixed(4)}->${destPt.lat.toFixed(4)},${destPt.lng.toFixed(4)}`;
            if (key === lastRouteKey) return;
            lastRouteKey = key;

            try {
                const stepsParam = role === 'driver' ? '&steps=true' : '';
                const url = `https://router.project-osrm.org/route/v1/driving/${ambPt.lng},${ambPt.lat};${destPt.lng},${destPt.lat}?overview=full&geometries=geojson${stepsParam}`;
                const res = await fetch(url);
                if (!res.ok) return;
                const data = await res.json();
                const route = data.routes?.[0];
                if (!route) return;

                const latLngs = route.geometry.coordinates.map(([lng, lat]) => [lat, lng]);
                const lineColor = role === 'driver' ? '#2563eb' : '#16a34a';
                if (routeLine) {
                    routeLine.setLatLngs(latLngs);
                } else {
                    routeLine = L.polyline(latLngs, { color: lineColor, weight: 5, opacity: 0.9 }).addTo(map);
                    if (role === 'patient' && !userDragged) {
                        map.fitBounds(routeLine.getBounds(), { padding: [36, 36] });
                    }
                }

                // Update Driver Turn-by-Turn Banner
                if (role === 'driver' && navBanner) {
                    const steps = route.legs?.[0]?.steps || [];
                    const nextStep = steps.length > 1 ? steps[1] : steps[0];
                    const turn = formatTurnInstruction(nextStep);
                    document.getElementById(`${containerId}-navArrow`).textContent = turn.arrow;
                    document.getElementById(`${containerId}-navDist`).textContent = turn.distText;
                    document.getElementById(`${containerId}-navText`).textContent = turn.text;
                }

                if (typeof onRouteInfo === 'function') {
                    onRouteInfo({
                        distanceKm: (route.distance / 1000).toFixed(1),
                        etaMinutes: Math.max(1, Math.round(route.duration / 60))
                    });
                }
            } catch (_) { }
        }

        return {
            map,
            update,
            recenter() {
                userDragged = false;
                if (role === 'driver' && currentAmbPt) {
                    map.setView([currentAmbPt.lat, currentAmbPt.lng], 16, { animate: true });
                } else if (routeLine) {
                    map.fitBounds(routeLine.getBounds(), { padding: [36, 36], animate: true });
                }
            }
        };
    }

    global.createLifeFlowMap = createLifeFlowMap;
})(window);