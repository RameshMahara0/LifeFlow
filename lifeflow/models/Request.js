const mongoose = require('mongoose');

const requestSchema = new mongoose.Schema({
    patientName: { type: String, required: true },
    phoneNumber: { type: String, required: true },
    emergencyType: { type: String, required: true },
    symptoms: { type: String, required: true },
    address: { type: String, required: true },
    priorityScore: { type: Number, required: true },
    location: {
        lat: { type: Number, required: true },
        lng: { type: Number, required: true }
    },
    status: { type: String, default: 'Pending' }, // Pending, Claimed, Dispatched
    claimedByDriver: { type: String, default: null },
    driverPhone: { type: String, default: '9876543210' },
    vehicleNumber: { type: String, default: 'KA-01-EM-9111' },
    assignedHospital: { type: String, default: null },
    createdAt: { type: Date, default: Date.now }
});

module.exports = mongoose.model('Request', requestSchema);