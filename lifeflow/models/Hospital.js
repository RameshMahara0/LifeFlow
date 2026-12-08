const mongoose = require('mongoose');

const hospitalSchema = new mongoose.Schema({
    name: { type: String, required: true, unique: true },
    area: { type: String, default: 'Basavanagudi, Bengaluru' },
    address: { type: String, required: true },
    phoneNumber: { type: String, default: '' },
    email: { type: String, default: '' },
    allowedDomains: { type: [String], default: [] },
    accessCode: { type: String, default: '' },
    leadDoctor: { type: String, default: '' },
    doctors: { type: String, default: '' },
    totalBeds: { type: Number, default: 0 },
    availableBeds: { type: Number, required: true, default: 0 },
    icuBedsAvailable: { type: Number, default: 0 },
    icuBeds: { type: Number, default: 0 },
    operationTheatres: { type: String, default: '' },
    diagnostics24x7: { type: String, default: '' },
    specializations: { type: String, default: '' },
    facilities: { type: String, default: '' },
    checksAvailable: { type: String, default: '' },
    location: {
        lat: { type: Number, required: true },
        lng: { type: Number, required: true }
    }
}, { timestamps: true });

hospitalSchema.pre('save', function syncIcuBeds(next) {
    if (this.isModified('icuBedsAvailable') && !this.isModified('icuBeds')) {
        this.icuBeds = this.icuBedsAvailable;
    } else if (this.isModified('icuBeds') && !this.isModified('icuBedsAvailable')) {
        this.icuBedsAvailable = this.icuBeds;
    }
    next();
});

module.exports = mongoose.model('Hospital', hospitalSchema);