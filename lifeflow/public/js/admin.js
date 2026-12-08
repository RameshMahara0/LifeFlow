document.addEventListener('DOMContentLoaded', () => {
    loadHospitals();
});

async function loadHospitals() {
    const listContainer = document.getElementById('hospitalList');
    listContainer.innerHTML = `<p class="text-gray-500 col-span-2 text-center py-10">Fetching hospital data...</p>`;

    try {
        const response = await fetch('/api/hospitals');
        const hospitals = await response.json();

        if (hospitals.length === 0) {
            listContainer.innerHTML = `
                <div class="bg-white p-8 rounded-xl card-shadow border border-gray-200 text-center col-span-2">
                    <p class="text-gray-500">No hospitals found in database. Run your seed script!</p>
                </div>
            `;
            return;
        }

        listContainer.innerHTML = '';

        hospitals.forEach((hosp) => {
            let bedStatusColor = "bg-green-100 text-green-800 border-green-200";
            if (hosp.availableBeds === 0) {
                bedStatusColor = "bg-red-100 text-red-800 border-red-200";
            } else if (hosp.availableBeds < 3) {
                bedStatusColor = "bg-yellow-100 text-yellow-800 border-yellow-200";
            }

            const card = document.createElement('div');
            card.className = "bg-white p-6 rounded-xl card-shadow border border-gray-200 flex flex-col justify-between";
            card.innerHTML = `
                <div>
                    <div class="flex justify-between items-start mb-3">
                        <h2 class="text-xl font-bold text-gray-900">${hosp.name}</h2>
                        <span class="text-xs px-3 py-1 rounded-full font-bold border ${bedStatusColor}">
                            ${hosp.availableBeds > 0 ? `${hosp.availableBeds} Beds Available` : 'Fully Occupied'}
                        </span>
                    </div>
                    <p class="text-sm text-gray-600 mb-4">📍 Location Coordinates: (${hosp.location.lat}, ${hosp.location.lng})</p>
                    
                    <div class="grid grid-cols-2 gap-4 bg-gray-50 p-4 rounded-lg border border-gray-100 mb-4">
                        <div>
                            <span class="text-xs text-gray-500 block">General Available Beds</span>
                            <span class="text-lg font-black text-gray-800">${hosp.availableBeds}</span>
                        </div>
                        <div>
                            <span class="text-xs text-gray-500 block">ICU Units Available</span>
                            <span class="text-lg font-black text-gray-800">${hosp.icuBeds}</span>
                        </div>
                    </div>
                </div>
                
                <div class="flex items-center justify-between pt-2 border-t border-gray-100 text-xs text-gray-400">
                    <span>Node ID: BLR-HOSP-${hosp._id.slice(-4)}</span>
                    <span class="text-green-600 font-semibold">● Live Sync Active</span>
                </div>
            `;
            listContainer.appendChild(card);
        });

    } catch (err) {
        listContainer.innerHTML = `<p class="text-red-500 col-span-2 text-center py-10">Error loading hospitals: ${err.message}</p>`;
    }
}