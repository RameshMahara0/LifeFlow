const mongoose = require('mongoose');
const Hospital = require('./models/Hospital');

// Connect to MongoDB
mongoose.connect('mongodb://127.0.0.1:27017/lifeflow')
.then(async () => {
    console.log("Connected to MongoDB for seeding...");

    // Clear old hospitals so we don't duplicate
    await Hospital.deleteMany({});

    // Add sample hospitals in Bengaluru
    const sampleHospitals = [
        {
            name: "Manipal Hospital (Old Airport Road)",
            location: { lat: 12.9581, lng: 77.6483 },
            availableBeds: 5,
            icuBeds: 2
        },
        {
            name: "Apollo Hospital (Bannerghatta Road)",
            location: { lat: 12.8988, lng: 77.5960 },
            availableBeds: 3,
            icuBeds: 1
        },
        {
            name: "M.S. Ramaiah Memorial Hospital",
            location: { lat: 13.0318, lng: 77.5643 },
            availableBeds: 8,
            icuBeds: 4
        },
        {
            name: "Fortis Hospital (Cunningham Road)",
            location: { lat: 12.9857, lng: 77.5938 },
            availableBeds: 0, // Full beds test case!
            icuBeds: 0
        }
    ];

    await Hospital.insertMany(sampleHospitals);
    console.log("Sample hospitals added successfully!");
    process.exit();
})
.catch(err => {
    console.error("Seeding error:", err);
    process.exit(1);
});