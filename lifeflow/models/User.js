const mongoose = require('mongoose');
const crypto = require('crypto');

const userSchema = new mongoose.Schema({
    role: {
        type: String,
        enum: ['patient', 'driver', 'hospital', 'admin'],
        required: true
    },
    fullName: { type: String, required: true, trim: true },
    phoneNumber: { type: String, required: true, trim: true },
    gender: { type: String, default: '' },
    dateOfBirth: { type: Date, default: null },
    email: { type: String, required: true, lowercase: true, trim: true, unique: true },
    passwordHash: { type: String, required: true },

    // Driver fields
    altPhoneNumber: { type: String, default: '' },
    vehicleType: { type: String, default: '' },
    vehicleNumber: { type: String, default: '' },
    organizationName: { type: String, default: '' },
    organizationEmail: { type: String, default: '' },
    licenseNumber: { type: String, default: '' },
    licensePhotoUrl: { type: String, default: '' },
    idCardPhotoUrl: { type: String, default: '' },

    // Hospital session & one-time 5-digit access code fields
    hospitalId: { type: mongoose.Schema.Types.ObjectId, ref: 'Hospital', default: null },
    hospitalName: { type: String, default: '' },
    sessionAccessCode: { type: String, default: '' },
    sessionCodeExpiresAt: { type: Date, default: null },

    createdAt: { type: Date, default: Date.now }
});

userSchema.virtual('password')
    .get(function getPassword() {
        return this._plainPassword;
    })
    .set(function setPlainPassword(val) {
        this._plainPassword = val;
        if (val) {
            this.setPassword(val);
        }
    });

userSchema.methods.setPassword = function setPassword(plainPassword) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(String(plainPassword), salt, 64).toString('hex');
    this.passwordHash = `${salt}:${hash}`;
};

userSchema.methods.verifyPassword = function verifyPassword(plainPassword) {
    if (!this.passwordHash || !this.passwordHash.includes(':')) return false;
    const [salt, originalHash] = this.passwordHash.split(':');
    const computedHash = crypto.scryptSync(String(plainPassword), salt, 64).toString('hex');
    const originalBuf = Buffer.from(originalHash, 'hex');
    const computedBuf = Buffer.from(computedHash, 'hex');
    if (originalBuf.length !== computedBuf.length) return false;
    return crypto.timingSafeEqual(originalBuf, computedBuf);
};

userSchema.pre('validate', function ensurePasswordHash() {
    if (!this.passwordHash && this._plainPassword) {
        this.setPassword(this._plainPassword);
    }
});

module.exports = mongoose.model('User', userSchema);