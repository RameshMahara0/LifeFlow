require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');

// Import Mongoose Models
const Request = require('./models/Request');
const Hospital = require('./models/Hospital');
const User = require('./models/User');

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static('public'));

// ==========================================
// SERVER-SENT EVENTS (SSE) LIVE STREAM REGISTRY
// ==========================================
const requestStreamClients = new Map(); // requestId -> Set<res>

function addStreamClient(requestId, res) {
    const key = String(requestId);
    if (!requestStreamClients.has(key)) {
        requestStreamClients.set(key, new Set());
    }
    requestStreamClients.get(key).add(res);
}

function removeStreamClient(requestId, res) {
    const key = String(requestId);
    const clients = requestStreamClients.get(key);
    if (!clients) return;
    clients.delete(res);
    if (clients.size === 0) {
        requestStreamClients.delete(key);
    }
}

function broadcastRequestUpdate(requestDoc) {
    if (!requestDoc || !requestDoc._id) return;
    const key = String(requestDoc._id);
    const clients = requestStreamClients.get(key);
    if (!clients || clients.size === 0) return;

    const payload = `event: request-update\ndata: ${JSON.stringify(requestDoc)}\n\n`;
    for (const clientRes of clients) {
        clientRes.write(payload);
    }
}

// Ensure uploads directory exists for driver license & ID card files
const driverUploadDir = path.join(__dirname, 'public', 'uploads', 'drivers');
fs.mkdirSync(driverUploadDir, { recursive: true });

const driverStorage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, driverUploadDir),
    filename: (_req, file, cb) => {
        const safeExt = path.extname(file.originalname || '').toLowerCase() || '.jpg';
        const uniqueName = `${Date.now()}-${Math.round(Math.random() * 1e6)}${safeExt}`;
        cb(null, uniqueName);
    }
});

const uploadDriverDocs = multer({
    storage: driverStorage,
    limits: { fileSize: 100 * 1024 * 1024 }
});

// ==========================================
// 1. MAX-HEAP PRIORITY QUEUE CLASS
// ==========================================
class MaxHeap {
    constructor() {
        this.heap = [];
    }

    reset() {
        this.heap = [];
    }

    insert(request) {
        this.heap.push(request);
        this.bubbleUp();
    }

    bubbleUp() {
        let index = this.heap.length - 1;
        while (index > 0) {
            let parentIndex = Math.floor((index - 1) / 2);
            if (this.heap[parentIndex].priorityScore >= this.heap[index].priorityScore) break;

            let temp = this.heap[parentIndex];
            this.heap[parentIndex] = this.heap[index];
            this.heap[index] = temp;
            index = parentIndex;
        }
    }

    peek() {
        return this.heap.length > 0 ? this.heap[0] : null;
    }
}

const emergencyHeap = new MaxHeap();

async function syncHeapFromDatabase() {
    try {
        const pendingRequests = await Request.find({ status: 'Pending' }).sort({ priorityScore: -1, createdAt: -1 });
        emergencyHeap.reset();
        for (const reqDoc of pendingRequests) {
            emergencyHeap.insert(reqDoc);
        }
        console.log(`Synced Max-Heap with ${pendingRequests.length} pending emergency request(s).`);
    } catch (err) {
        console.error("Failed to seed emergency heap from MongoDB:", err.message);
    }
}

// ==========================================
// REAL BASAVANAGUDI 24/7 HOSPITALS SEED DATA
// ==========================================
const BASAVANAGUDI_24X7_HOSPITALS = [
    {
        name: "The Bangalore Hospital",
        area: "Basavanagudi, Bengaluru",
        address: "No. 202, Rashtriya Vidyalaya Road, Basavanagudi, Bengaluru 560004",
        phoneNumber: "080-26572601",
        email: "emergency@bangalorehospital.co.in",
        allowedDomains: ["bangalorehospital.co.in", "bangalorehospital.org"],
        accessCode: "10428",
        leadDoctor: "Senior Critical Care & Multi-Specialty Panel (54 Doctors)",
        doctors: "54 Doctors across Medicine, Surgery, Orthopaedics, Critical Care & Anaesthesia",
        totalBeds: 55,
        availableBeds: 14,
        icuBedsAvailable: 5,
        operationTheatres: "Multi-specialty Operation Theatres",
        diagnostics24x7: "24/7 Emergency Lab, Imaging & 24/7 Pharmacy",
        specializations: "24/7 Emergency & Critical Care, General Medicine, Surgery, Orthopaedics",
        facilities: "24/7 Emergency Dept, ICU, Operation Theatres, 24/7 Pharmacy",
        checksAvailable: "24/7 Lab Diagnostics, X-Ray, ECG, Blood & Pharmacy Support",
        location: { lat: 12.9416, lng: 77.5754 }
    },
    {
        name: "Bharathi Multispeciality Hospital",
        area: "Basavanagudi, Bengaluru",
        address: "No. 42/77, South End Road, Tata Silk Farm, Basavanagudi, Bengaluru 560004",
        phoneNumber: "+91-8431167093",
        email: "info@bharathihosp.com",
        allowedDomains: ["bharathihosp.com", "bharathihospital.in"],
        accessCode: "20874",
        leadDoctor: "Dr. Rajeev Philip & Dr. G. N. Ravindranath",
        doctors: "Dr. Rajeev Philip, Dr. Radhika Lakshmaiah, Dr. G. N. Ravindranath, Dr. Dhruva H. M., Dr. Kavya Venkatesh",
        totalBeds: 40,
        availableBeds: 11,
        icuBedsAvailable: 4,
        operationTheatres: "Laminar-Flow Modular OT & Surgical Suite",
        diagnostics24x7: "24/7 In-House Pathology Lab & 24/7 Dialysis",
        specializations: "24/7 Emergency & Trauma, Medicine, Surgery, Orthopaedics, OBG, Paediatrics, Urology",
        facilities: "24/7 Emergency, ICU with Ventilators, Modular OT, 24/7 Dialysis",
        checksAvailable: "24/7 In-House Pathology Lab, C-Arm & Surgical Suite",
        location: { lat: 12.9388, lng: 77.5742 }
    },
    {
        name: "KIMS Hospital (Kempegowda Institute of Medical Sciences)",
        area: "Basavanagudi, Bengaluru",
        address: "Krishna Rajendra Road (K.R. Road), Basavanagudi, Bengaluru 560004",
        phoneNumber: "080-26676722",
        email: "er@kimsbangalore.edu.in",
        allowedDomains: ["kimsbangalore.edu.in"],
        accessCode: "30915",
        leadDoctor: "Critical Care, MICU, SICU, RICU & Trauma Command Team",
        doctors: "Full Teaching & Super-Specialty Consultant Roster (Medicine, Surgery, ICU, Anaesthesia, Trauma)",
        totalBeds: 355,
        availableBeds: 38,
        icuBedsAvailable: 12,
        operationTheatres: "Multi-Theatre Tertiary Surgical Complex",
        diagnostics24x7: "24/7 Central Clinical Laboratory, Radiology & Blood Bank",
        specializations: "24/7 Tertiary Emergency & Trauma, MICU, SICU, RICU, Burns ICU, Super-Specialties",
        facilities: "24/7 Emergency Dept, Specialized ICUs, Operation Theatres, 24/7 Blood Bank",
        checksAvailable: "24/7 Central Lab, Imaging & Emergency Diagnostics",
        location: { lat: 12.9465, lng: 77.5749 }
    },
    {
        name: "Trustwell Hospitals",
        area: "Basavanagudi, Bengaluru",
        address: "No. 14, Major Unnikrishnan Road, Vani Vilas Road, Basavanagudi, Bengaluru 560004",
        phoneNumber: "+91-80-45666777",
        email: "emergency@trustwellhospitals.com",
        allowedDomains: ["trustwellhospitals.com"],
        accessCode: "40562",
        leadDoctor: "Dr. Mohammad Samir & Dr. Shaheer Ahmed (Emergency Medicine)",
        doctors: "Dr. Mohammad Samir, Dr. Shaheer Ahmed & 30+ Specialty & Critical Care Consultants",
        totalBeds: 120,
        availableBeds: 19,
        icuBedsAvailable: 6,
        operationTheatres: "Advanced Surgical & Minimal Access Operation Theatres",
        diagnostics24x7: "24/7 Clinical Lab, Pathology, Blood Bank, 3T MRI & 128-Slice CT",
        specializations: "24/7 Emergency & Trauma, Neuro Sciences, Gastro Sciences, Cardiology, Critical Care",
        facilities: "24/7 ER Trauma Centre, ICU & Mobile ICU Ambulance, OTs, 24/7 Blood Bank & Pharmacy",
        checksAvailable: "24/7 Clinical Lab, Pathology, 3 Tesla MRI & 128-Slice CT",
        location: { lat: 12.9432, lng: 77.5718 }
    },
    {
        name: "Sri Shankara Cancer Hospital & Research Centre",
        area: "Shankarapuram, Basavanagudi, Bengaluru",
        address: "1st Cross, Shankara Math Premises, Shankarapuram, Basavanagudi, Bengaluru 560004",
        phoneNumber: "080-46484424",
        email: "queries@sschrc.org",
        allowedDomains: ["srishankaracancerhospital.org", "sschrc.org"],
        accessCode: "50739",
        leadDoctor: "Dr. B. S. Srinath & Dr. Manjunath Sastry (Surgical Oncology)",
        doctors: "Dr. B. S. Srinath, Dr. Manjunath Sastry, Dr. Srivatsa H G, Dr. Sanjeev Kulkarni, Dr. Vishnu Kurpad",
        totalBeds: 110,
        availableBeds: 16,
        icuBedsAvailable: 5,
        operationTheatres: "Oncology & Robotic Surgery Operation Theatres",
        diagnostics24x7: "24/7 Oncology Pathology, Molecular Lab & Advanced Imaging",
        specializations: "Surgical & Medical Oncology, Bone Marrow Transplant, Robotic Surgery, Critical Care",
        facilities: "24/7 Clinical Support, Critical Care Unit, Modular & Robotic OTs, BMT Unit",
        checksAvailable: "24/7 Pathology, Diagnostic Imaging & Lab Support",
        location: { lat: 12.9498, lng: 77.5734 }
    },
    {
        name: "Rangadore Memorial Hospital",
        area: "Shankarapuram, Basavanagudi, Bengaluru",
        address: "1st Cross Road, Shankarapuram, Basavanagudi, Bengaluru 560004",
        phoneNumber: "+91-80-26983300",
        email: "info@rmhospital.in",
        allowedDomains: ["rmhospital.in", "rangadorememorialhospital.com"],
        accessCode: "61204",
        leadDoctor: "Multi-Specialty Emergency & Critical Care Team",
        doctors: "Specialists across General Medicine, Surgery, Nephrology, Pulmonology, Urology, Pediatrics & Oncology",
        totalBeds: 150,
        availableBeds: 24,
        icuBedsAvailable: 7,
        operationTheatres: "4 Multi-Specialty Operation Theatres",
        diagnostics24x7: "24/7 Lab Reports (7259916291), Radiology, CT & Ultrasound",
        specializations: "24/7 Emergency, Nephrology, Pulmonology, Urology, Gastroenterology, General Surgery",
        facilities: "24/7 Casualty, Medical & Surgical ICU, Dialysis Unit, 24/7 Pharmacy",
        checksAvailable: "24/7 Diagnostics, Lab Reports, Imaging & Blood Panel",
        location: { lat: 12.9504, lng: 77.5721 }
    },
    {
        name: "AV Hospital",
        area: "Basavanagudi, Bengaluru",
        address: "No. 9, Patalamma Temple Street, Basavanagudi, Bengaluru 560004",
        phoneNumber: "+91-80-26576888",
        email: "info@avhospital.co.in",
        allowedDomains: ["avhospital.co.in"],
        accessCode: "71845",
        leadDoctor: "Dr. M. Ramesh (Laparoscopic & Minimal Access Surgery)",
        doctors: "Dr. M. Ramesh & Senior Surgical, OBG, Urology & Critical Care Consultants",
        totalBeds: 75,
        availableBeds: 15,
        icuBedsAvailable: 5,
        operationTheatres: "Advanced Laparoscopic & Endoscopic Surgical Suites",
        diagnostics24x7: "24/7 Clinical Lab, Ultrasound, X-Ray & Emergency Pharmacy",
        specializations: "24/7 Emergency, Advanced Laparoscopy, Gastroenterology, Gynecology, Urology",
        facilities: "24/7 Emergency Care, Post-Op ICU, Laparoscopic OTs, Pharmacy",
        checksAvailable: "24/7 Pathology Lab, Digital X-Ray, USG & Pre-Op Panels",
        location: { lat: 12.9369, lng: 77.5758 }
    },
    {
        name: "Trinity Hospital & Heart Foundation",
        area: "Basavanagudi, Bengaluru",
        address: "Near Teachers College Circle, Rashtriya Vidyalaya Road, Basavanagudi, Bengaluru 560004",
        phoneNumber: "+91-80-40136999",
        email: "care@trinityhospitalbangalore.com",
        allowedDomains: ["trinityhospitalbangalore.com"],
        accessCode: "82419",
        leadDoctor: "Dr. B. G. Muralidhara (Cardiology & Vascular Surgery)",
        doctors: "Interventional Cardiology, Cardiothoracic & Vascular Surgery, Emergency Critical Care Team",
        totalBeds: 85,
        availableBeds: 17,
        icuBedsAvailable: 8,
        operationTheatres: "24/7 Cardiac Cath Lab & Cardiothoracic OTs",
        diagnostics24x7: "24/7 Cardiac Biomarkers, ECG, 2D Echo, Doppler & Emergency Lab",
        specializations: "24/7 Cardiac Emergency, Angioplasty (PCI), Vascular Surgery, General Medicine",
        facilities: "24/7 Chest Pain Clinic, CCU/ICU, Cath Lab, Cardiac Ambulance",
        checksAvailable: "Troponin, ECG, 2D Echo, Coronary Angiography & 24/7 Lab",
        location: { lat: 12.9395, lng: 77.5761 }
    },
    {
        name: "HIMAS Hospital",
        area: "Basavanagudi, Bengaluru",
        address: "No. 3, Kariyappa Road, Opposite Krishna Rao Park, Basavanagudi, Bengaluru 560004",
        phoneNumber: "+91-80-47055554",
        email: "care@himashospital.com",
        allowedDomains: ["himashospital.com"],
        accessCode: "93560",
        leadDoctor: "Senior General, Laparoscopic & Emergency Surgery Team",
        doctors: "General Surgery, Urology, Gynecology, Internal Medicine & Emergency Duty Doctors",
        totalBeds: 60,
        availableBeds: 13,
        icuBedsAvailable: 4,
        operationTheatres: "Modular Laparoscopic & Emergency Operation Theatres",
        diagnostics24x7: "24/7 ECG, Clinical Lab, Ultrasound & X-Ray",
        specializations: "24/7 Emergency Care, Laparoscopic Surgery, Urology, Gynecology, Internal Medicine",
        facilities: "24/7 Casualty, ICU, Surgical OTs, 24/7 Pharmacy",
        checksAvailable: "24/7 ECG, Blood Panel, X-Ray & Diagnostic Imaging",
        location: { lat: 12.9453, lng: 77.5766 }
    },
    {
        name: "Brindhavvan Areion Hospital",
        area: "Basavanagudi / Chamarajpet Border, Bengaluru",
        address: "17, 4th Main Road, Chamarajpet / Basavanagudi Vicinity, Bengaluru 560018",
        phoneNumber: "080-26257700",
        email: "care@brindhavvanareionhospitals.com",
        allowedDomains: ["brindhavvanareionhospitals.com"],
        accessCode: "94782",
        leadDoctor: "24/7 Emergency & Critical Care Consultant Panel",
        doctors: "15+ Senior Specialists across Cardiology, General Surgery, Orthopaedics, OBG & Pediatrics",
        totalBeds: 90,
        availableBeds: 20,
        icuBedsAvailable: 6,
        operationTheatres: "Advanced Surgical & Laparoscopic Operation Theatres",
        diagnostics24x7: "24/7 On-Site Laboratory, Imaging, ECG & In-House Pharmacy",
        specializations: "24/7 Emergency & Trauma, Adult/NICU/PICU Critical Care, Cardiology, OBG, Surgery",
        facilities: "24/7 Emergency Unit, Ambulance Service (080-26257700), Adult/Neonatal ICU, Pharmacy",
        checksAvailable: "24/7 Pathology Lab, ECG, Imaging & Emergency Panels",
        location: { lat: 12.9541, lng: 77.5678 }
    }
];

async function seedBasavanagudiHospitals() {
    try {
        for (const h of BASAVANAGUDI_24X7_HOSPITALS) {
            await Hospital.findOneAndUpdate(
                { name: h.name },
                {
                    $set: {
                        accessCode: h.accessCode,
                        allowedDomains: h.allowedDomains,
                        area: h.area,
                        address: h.address,
                        phoneNumber: h.phoneNumber,
                        email: h.email,
                        doctors: h.doctors,
                        totalBeds: h.totalBeds,
                        operationTheatres: h.operationTheatres,
                        diagnostics24x7: h.diagnostics24x7,
                        specializations: h.specializations,
                        facilities: h.facilities,
                        checksAvailable: h.checksAvailable,
                        location: h.location
                    },
                    $setOnInsert: {
                        availableBeds: h.availableBeds,
                        icuBedsAvailable: h.icuBedsAvailable,
                        leadDoctor: h.leadDoctor
                    }
                },
                { upsert: true, returnDocument: 'after' }
            );
        }
        const allowedNames = BASAVANAGUDI_24X7_HOSPITALS.map((item) => item.name);
        await Hospital.deleteMany({ name: { $nin: allowedNames } });
        console.log("Synced access codes, domains, and Basavanagudi 24/7 hospitals in MongoDB.");
    } catch (err) {
        console.error("Failed to seed Basavanagudi hospitals:", err.message);
    }
}

// Connect to MongoDB (uses MONGO_URI if set, otherwise local lifeflow DB)
const mongoUri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/lifeflow';
mongoose.connect(mongoUri)
    .then(async () => {
        console.log("Connected to MongoDB successfully!");
        await seedBasavanagudiHospitals();
        await syncHeapFromDatabase();
    })
    .catch(err => {
        console.error("MongoDB connection error:", err);
    });

// ==========================================
// REAL ADDRESS GEOCODER HELPER (FOR AMBULANCE PICKUP)
// ==========================================
async function getCoordinatesFromAddress(address) {
    const clean = String(address || '').trim();
    if (!clean) return null;

    try {
        const res = await fetch(
            `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&q=${encodeURIComponent(clean)}`,
            {
                headers: { 'User-Agent': 'LifeFlow-Emergency-Dispatch/1.0' }
            }
        );
        if (!res.ok) return null;

        const results = await res.json();
        if (!Array.isArray(results) || results.length === 0) return null;

        const lat = Number(results[0].lat);
        const lng = Number(results[0].lon);
        if (Number.isNaN(lat) || Number.isNaN(lng)) return null;

        return { lat, lng };
    } catch (_) {
        return null;
    }
}

// ==========================================
// AUTH & DOMAIN HELPERS (HOSPITAL DOMAIN MATCHING + ONE-TIME CODE)
// ==========================================
const BLOCKED_PERSONAL_EMAIL_DOMAINS = new Set([
    'gmail.com',
    'googlemail.com',
    'yahoo.com',
    'yahoo.in',
    'outlook.com',
    'hotmail.com',
    'live.com',
    'icloud.com',
    'proton.me',
    'protonmail.com',
    'rediffmail.com'
]);

function extractEmailDomain(email) {
    const clean = String(email || '').toLowerCase().trim();
    const match = /^[^\s@]+@([a-z0-9-]+(?:\.[a-z0-9-]+)+)$/.exec(clean);
    return match ? match[1] : '';
}

function isOfficialHospitalEmail(email) {
    const domain = extractEmailDomain(email);
    if (!domain) return false;
    return !BLOCKED_PERSONAL_EMAIL_DOMAINS.has(domain);
}

function generateFiveDigitCode() {
    return String(crypto.randomInt(10000, 100000));
}

async function findHospitalByEmailDomain(email) {
    const domain = extractEmailDomain(email);
    if (!domain || BLOCKED_PERSONAL_EMAIL_DOMAINS.has(domain)) return null;

    const byAllowedDomain = await Hospital.findOne({ allowedDomains: domain });
    if (byAllowedDomain) return byAllowedDomain;

    const allHospitals = await Hospital.find();
    return allHospitals.find((h) => extractEmailDomain(h.email) === domain) || null;
}

// ==========================================
// AUTH ROUTES: PATIENT, DRIVER, HOSPITAL STAFF & LOGIN
// ==========================================
app.post('/api/auth/patient/register', async (req, res) => {
    try {
        const { fullName, phoneNumber, gender, dateOfBirth, email, password, address } = req.body;
        const existing = await User.findOne({
            $or: [{ email: (email || '').toLowerCase().trim() }, { phoneNumber: (phoneNumber || '').trim() }]
        });
        if (existing) {
            return res.status(400).json({ error: 'Account with this email or phone number already exists.' });
        }

        const user = new User({
            role: 'patient',
            fullName,
            phoneNumber,
            gender,
            dateOfBirth: dateOfBirth || null,
            email,
            password
        });
        await user.save();

        res.status(201).json({
            message: 'Citizen account created successfully!',
            user: {
                id: user._id,
                role: user.role,
                fullName: user.fullName,
                phoneNumber: user.phoneNumber,
                email: user.email,
                address: address || ''
            }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post(
    '/api/auth/driver/register',
    uploadDriverDocs.fields([
        { name: 'licensePhoto', maxCount: 1 },
        { name: 'idCardPhoto', maxCount: 1 }
    ]),
    async (req, res) => {
        try {
            const {
                fullName,
                phoneNumber,
                altPhoneNumber,
                email,
                password,
                vehicleType,
                vehicleNumber,
                organizationName,
                organizationEmail,
                licenseNumber
            } = req.body;

            const cleanEmail = (email || '').toLowerCase().trim();
            const cleanPhone = (phoneNumber || '').trim();

            if (!fullName || !cleanPhone || !cleanEmail || !password) {
                return res.status(400).json({ error: 'Name, phone number, email, and password are required.' });
            }

            const existing = await User.findOne({
                $or: [{ email: cleanEmail }, { phoneNumber: cleanPhone }]
            });
            if (existing) {
                return res.status(400).json({ error: 'Responder account with this email or phone number already exists.' });
            }

            const licenseFile = req.files?.licensePhoto?.[0];
            const idCardFile = req.files?.idCardPhoto?.[0];

            const driverUser = new User({
                role: 'driver',
                fullName: fullName.trim(),
                phoneNumber: cleanPhone,
                altPhoneNumber: (altPhoneNumber || '').trim(),
                email: cleanEmail,
                password,
                vehicleType: vehicleType || 'Advanced Life Support (ALS)',
                vehicleNumber: (vehicleNumber || '').trim().toUpperCase(),
                organizationName: (organizationName || '').trim(),
                organizationEmail: (organizationEmail || '').toLowerCase().trim(),
                licenseNumber: (licenseNumber || '').trim().toUpperCase(),
                licensePhotoUrl: licenseFile ? `/uploads/drivers/${licenseFile.filename}` : '',
                idCardPhotoUrl: idCardFile ? `/uploads/drivers/${idCardFile.filename}` : ''
            });

            await driverUser.save();

            res.status(201).json({
                message: 'Responder account created successfully!',
                user: {
                    id: driverUser._id,
                    role: driverUser.role,
                    fullName: driverUser.fullName,
                    phoneNumber: driverUser.phoneNumber,
                    altPhoneNumber: driverUser.altPhoneNumber,
                    email: driverUser.email,
                    vehicleType: driverUser.vehicleType,
                    vehicleNumber: driverUser.vehicleNumber,
                    organizationName: driverUser.organizationName,
                    organizationEmail: driverUser.organizationEmail,
                    licenseNumber: driverUser.licenseNumber,
                    licensePhotoUrl: driverUser.licensePhotoUrl,
                    idCardPhotoUrl: driverUser.idCardPhotoUrl
                }
            });
        } catch (err) {
            res.status(500).json({ error: err.message });
        }
    }
);

async function handleHospitalRegister(req, res) {
    try {
        const { fullName, phoneNumber, email, password, confirmPassword } = req.body;

        const cleanName = String(fullName || '').trim();
        const cleanEmail = String(email || '').toLowerCase().trim();
        const cleanPhone = String(phoneNumber || '').trim();

        if (!cleanName || !cleanPhone || !cleanEmail || !password) {
            return res.status(400).json({ error: 'Full name, phone number, hospital email, and password are required.' });
        }

        if (!isOfficialHospitalEmail(cleanEmail)) {
            return res.status(400).json({
                error: 'Please register with an official hospital email address (Gmail, Yahoo, Outlook, etc. are not allowed).'
            });
        }

        if (confirmPassword !== undefined && password !== confirmPassword) {
            return res.status(400).json({ error: 'Password and Confirm Password do not match.' });
        }

        const matchedHospital = await findHospitalByEmailDomain(cleanEmail);
        if (!matchedHospital) {
            const domain = extractEmailDomain(cleanEmail);
            return res.status(400).json({
                error: `Email domain "@${domain}" does not match any verified Basavanagudi 24/7 hospital.`
            });
        }

        const existingUser = await User.findOne({
            $or: [{ email: cleanEmail }, { phoneNumber: cleanPhone }]
        });
        if (existingUser) {
            return res.status(400).json({ error: 'An account with this hospital email or phone number already exists.' });
        }

        const hospitalUser = new User({
            role: 'hospital',
            fullName: cleanName,
            phoneNumber: cleanPhone,
            email: cleanEmail,
            password,
            hospitalId: matchedHospital._id,
            hospitalName: matchedHospital.name
        });
        await hospitalUser.save();

        res.status(201).json({
            message: `Hospital staff account created for ${matchedHospital.name}! Sign in to generate your one-time 5-digit security code.`,
            user: {
                id: hospitalUser._id,
                role: 'hospital',
                fullName: hospitalUser.fullName,
                phoneNumber: hospitalUser.phoneNumber,
                email: hospitalUser.email,
                hospitalId: matchedHospital._id,
                hospitalName: matchedHospital.name
            }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
}

app.post('/api/auth/hospital/register', handleHospitalRegister);
app.post('/api/register', handleHospitalRegister);

app.post('/api/auth/login', async (req, res) => {
    try {
        const { identifier, email, emailOrPhone, password, role, vehicleNumber } = req.body;
        const cleanId = (identifier || email || emailOrPhone || '').trim();

        if (role === 'hospital' && !isOfficialHospitalEmail(cleanId) && !/^\d{6,15}$/.test(cleanId)) {
            return res.status(400).json({
                error: 'Please sign in with a valid official hospital email address or registered phone number.'
            });
        }

        const query = {
            $or: [{ email: cleanId.toLowerCase() }, { phoneNumber: cleanId }]
        };
        if (role) {
            query.role = role;
        }

        const user = await User.findOne(query);
        if (!user || !user.verifyPassword(password)) {
            return res.status(401).json({ error: 'Invalid credentials. Please check your hospital email/phone and password.' });
        }

        if (user.role === 'hospital') {
            const matchedHospital =
                (user.hospitalId && await Hospital.findById(user.hospitalId)) ||
                (await findHospitalByEmailDomain(user.email));

            if (!matchedHospital) {
                return res.status(403).json({
                    error: 'Your email domain is not linked to any verified Basavanagudi 24/7 hospital.'
                });
            }

            const freshCode = generateFiveDigitCode();
            user.hospitalId = matchedHospital._id;
            user.hospitalName = matchedHospital.name;
            user.sessionAccessCode = freshCode;
            user.sessionCodeExpiresAt = new Date(Date.now() + 15 * 60 * 1000);
            await user.save();

            return res.json({
                message: `Authenticated for ${matchedHospital.name}. Use this one-time 5-digit code on your hospital card.`,
                user: {
                    id: user._id,
                    role: user.role,
                    fullName: user.fullName,
                    phoneNumber: user.phoneNumber,
                    email: user.email,
                    hospitalId: matchedHospital._id,
                    hospitalName: matchedHospital.name
                },
                oneTimeCode: freshCode,
                assignedHospital: {
                    _id: matchedHospital._id,
                    name: matchedHospital.name
                }
            });
        }

        res.json({
            message: 'Login successful!',
            user: {
                id: user._id,
                role: user.role,
                fullName: user.fullName,
                phoneNumber: user.phoneNumber,
                email: user.email,
                vehicleNumber: vehicleNumber || user.vehicleNumber || '',
                vehicleType: user.vehicleType || '',
                organizationName: user.organizationName || ''
            }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 2. API ROUTE: SUBMIT AN EMERGENCY REQUEST OR HOSPITAL SIGNAL
// ==========================================
app.post('/api/requests', async (req, res) => {
    try {
        const {
            patientName,
            phoneNumber,
            emergencyType,
            symptoms,
            address,
            priorityScore,
            lat,
            lng,
            assignedHospital,
            isHospitalSignal
        } = req.body;

        const hospitalSignalMode = Boolean(isHospitalSignal) || Boolean(req.body.hospitalSignal);
        let location = null;
        let resolvedAddress = String(address || '').trim();

        if (lat !== undefined && lng !== undefined && !Number.isNaN(Number(lat)) && !Number.isNaN(Number(lng))) {
            location = { lat: Number(lat), lng: Number(lng) };
        } else if (hospitalSignalMode) {
            // Non-address approach for direct hospital intake: use selected hospital's known coordinates
            const targetHosp = assignedHospital
                ? await Hospital.findOne({ name: String(assignedHospital).trim() })
                : null;
            location = targetHosp?.location || { lat: 12.9416, lng: 77.5754 };
            if (!resolvedAddress) {
                resolvedAddress = targetHosp?.address || `${assignedHospital || 'Hospital'} Direct Intake`;
            }
        } else {
            location = await getCoordinatesFromAddress(resolvedAddress);
        }

        if (!location) {
            return res.status(400).json({
                error: "Could not determine real coordinates for the pickup address. Please enter a more specific address or capture GPS."
            });
        }

        const newRequest = new Request({
            patientName,
            phoneNumber,
            emergencyType,
            symptoms,
            address: resolvedAddress || 'Direct Hospital Admission',
            priorityScore: Number(priorityScore || 75),
            location,
            ...(assignedHospital ? { assignedHospital } : {}),
            status: 'Pending'
        });
        await newRequest.save();

        emergencyHeap.insert(newRequest);

        res.status(201).json({
            message: hospitalSignalMode
                ? "Hospital admission signal sent successfully!"
                : "Emergency request processed successfully!",
            request: newRequest
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 3. API ROUTE: GET ALL EMERGENCY REQUESTS
// ==========================================
app.get('/api/requests', async (req, res) => {
    try {
        const requests = await Request.find().sort({ priorityScore: -1, createdAt: -1 });
        res.json(requests);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 3A. SSE ROUTE: LIVE PUSH STREAM FOR ONE REQUEST
// ==========================================
app.get('/api/requests/:id/stream', async (req, res) => {
    const requestId = req.params.id;
    try {
        const currentDoc = await Request.findById(requestId);
        if (!currentDoc) {
            return res.status(404).json({ error: "Emergency request not found." });
        }

        res.writeHead(200, {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache, no-transform',
            'Connection': 'keep-alive'
        });

        addStreamClient(requestId, res);
        res.write(`event: request-update\ndata: ${JSON.stringify(currentDoc)}\n\n`);

        const keepAliveTimer = setInterval(() => {
            res.write(': keepalive\n\n');
        }, 20000);

        req.on('close', () => {
            clearInterval(keepAliveTimer);
            removeStreamClient(requestId, res);
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 3B. API ROUTE: GET SINGLE EMERGENCY REQUEST BY ID
// ==========================================
app.get('/api/requests/:id', async (req, res) => {
    try {
        const request = await Request.findById(req.params.id);
        if (!request) {
            return res.status(404).json({ error: "Emergency request not found." });
        }
        res.json(request);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 4. API ROUTE: TRACK REQUEST BY PHONE (Live Patient Tracker)
// ==========================================
app.get('/api/requests/track/:phone', async (req, res) => {
    try {
        const request = await Request.findOne({ phoneNumber: req.params.phone }).sort({ createdAt: -1 });
        if (!request) {
            return res.status(404).json({ error: "No active emergency found for this phone number." });
        }
        res.json(request);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 5. API ROUTE: CLAIM AN EMERGENCY (Atomic Anti-Race Condition)
// ==========================================
app.patch('/api/requests/:id/claim', async (req, res) => {
    try {
        const { driverName, driverPhone, vehicleNumber, vehicleType } = req.body;

        const existing = await Request.findById(req.params.id);
        if (!existing) {
            return res.status(404).json({ error: "Emergency request not found" });
        }

        const claimedRequest = await Request.findOneAndUpdate(
            { _id: req.params.id, status: 'Pending' },
            {
                $set: {
                    status: 'Claimed',
                    claimedByDriver: driverName || 'Driver Rajesh',
                    driverPhone: driverPhone || '9876543210',
                    vehicleNumber: (vehicleNumber || 'KA-01-EM-9111').toUpperCase(),
                    vehicleType: vehicleType || 'ALS'
                }
            },
            { returnDocument: 'after' }
        );

        if (!claimedRequest) {
            return res.status(409).json({
                error: `Already accepted by ${existing.claimedByDriver || 'another ambulance unit'} (${existing.vehicleNumber || 'Active Unit'}).`
            });
        }

        broadcastRequestUpdate(claimedRequest);
        res.json({ message: "Emergency claimed successfully!", request: claimedRequest });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Status transition for driver & hospital workflow
app.patch('/api/requests/:id/status', async (req, res) => {
    try {
        const allowed = ['Pending', 'Claimed', 'Dispatched', 'Accepted', 'En Route', 'Arrived', 'Admitted', 'Completed'];
        const { status } = req.body;
        if (!allowed.includes(status)) {
            return res.status(400).json({ error: "Invalid status value." });
        }

        const updated = await Request.findByIdAndUpdate(
            req.params.id,
            { $set: { status } },
            { returnDocument: 'after' }
        );
        if (!updated) {
            return res.status(404).json({ error: "Emergency request not found" });
        }

        broadcastRequestUpdate(updated);
        res.json({ message: `Status updated to ${status}`, request: updated });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 5B. API ROUTE: UPDATE LIVE AMBULANCE GPS LOCATION
// ==========================================
app.patch('/api/requests/:id/location', async (req, res) => {
    try {
        const { lat, lng } = req.body;
        const parsedLat = Number(lat);
        const parsedLng = Number(lng);

        if (Number.isNaN(parsedLat) || Number.isNaN(parsedLng)) {
            return res.status(400).json({ error: "Valid lat and lng numbers are required." });
        }

        const updated = await Request.findByIdAndUpdate(
            req.params.id,
            { $set: { ambulanceLocation: { lat: parsedLat, lng: parsedLng } } },
            { returnDocument: 'after' }
        );

        if (!updated) {
            return res.status(404).json({ error: "Emergency request not found" });
        }

        broadcastRequestUpdate(updated);
        res.json({ message: "Ambulance location updated!", request: updated });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 5C. API ROUTE: MESSENGER THREAD (PATIENT, DRIVER & HOSPITAL SIGNAL)
// ==========================================
app.patch('/api/requests/:id/note', async (req, res) => {
    try {
        const rawText = req.body.note ?? req.body.reply ?? req.body.message ?? '';
        const cleanText = String(rawText).trim();
        if (!cleanText) {
            return res.status(400).json({ error: "Please enter a message before sending." });
        }

        const existing = await Request.findById(req.params.id);
        if (!existing) {
            return res.status(404).json({ error: "Emergency request not found" });
        }

        const senderLabel = req.body.sender === 'Driver' ? 'Driver' : 'Patient';
        const stamp = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        const entry = `[${senderLabel} ${stamp}]: ${cleanText}`;

        existing.symptoms = existing.symptoms
            ? `${existing.symptoms}\n${entry}`
            : entry;

        if (req.body.assignedHospital) {
            existing.assignedHospital = String(req.body.assignedHospital).trim();
        }

        await existing.save();

        broadcastRequestUpdate(existing);
        res.json({ message: "Message sent!", request: existing });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 6. API ROUTE: SELECT HOSPITAL & NOTIFY ADMIN
// ==========================================
app.patch('/api/requests/:id/select-hospital', async (req, res) => {
    try {
        const { hospitalName } = req.body;
        const request = await Request.findById(req.params.id);

        if (!request) {
            return res.status(404).json({ error: "Emergency request not found" });
        }

        const hospital = await Hospital.findOne({ name: hospitalName });
        if (!hospital) {
            return res.status(404).json({ error: "Hospital not found" });
        }
        if (hospital.availableBeds <= 0) {
            return res.status(400).json({ error: "Selected hospital is currently out of beds!" });
        }

        request.assignedHospital = hospitalName;
        request.status = 'Dispatched';
        await request.save();

        await Hospital.findByIdAndUpdate(
            hospital._id,
            { $inc: { availableBeds: -1 } },
            { returnDocument: 'after' }
        );

        broadcastRequestUpdate(request);
        res.json({ message: "Hospital assigned and notification sent to admin!", request });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 7. API ROUTE: HOSPITALS, 5-DIGIT ONE-TIME CODE VERIFY, BED RESERVATION & PATIENT REGISTRATION
// ==========================================
app.get('/api/hospitals', async (req, res) => {
    try {
        const search = String(req.query.search || '').trim().toLowerCase();
        const hospitals = await Hospital.find().sort({ name: 1 });

        const sanitized = hospitals.map((h) => ({
            _id: h._id,
            name: h.name,
            area: h.area,
            address: h.address,
            phoneNumber: h.phoneNumber,
            email: h.email,
            leadDoctor: h.leadDoctor,
            doctors: h.doctors,
            totalBeds: h.totalBeds,
            availableBeds: h.availableBeds,
            icuBedsAvailable: h.icuBedsAvailable,
            operationTheatres: h.operationTheatres,
            diagnostics24x7: h.diagnostics24x7,
            specializations: h.specializations,
            facilities: h.facilities,
            checksAvailable: h.checksAvailable,
            location: h.location
        }));

        if (!search) {
            return res.json(sanitized);
        }

        const filtered = sanitized.filter((h) =>
            [h.name, h.area, h.address, h.specializations, h.leadDoctor, h.doctors]
                .filter(Boolean)
                .some((field) => String(field).toLowerCase().includes(search))
        );
        res.json(filtered);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.get('/api/hospitals/:id', async (req, res) => {
    try {
        const h = await Hospital.findById(req.params.id);
        if (!h) {
            return res.status(404).json({ error: 'Hospital not found.' });
        }
        res.json({
            _id: h._id,
            name: h.name,
            area: h.area,
            address: h.address,
            phoneNumber: h.phoneNumber,
            email: h.email,
            leadDoctor: h.leadDoctor,
            doctors: h.doctors,
            totalBeds: h.totalBeds,
            availableBeds: h.availableBeds,
            icuBedsAvailable: h.icuBedsAvailable,
            operationTheatres: h.operationTheatres,
            diagnostics24x7: h.diagnostics24x7,
            specializations: h.specializations,
            facilities: h.facilities,
            checksAvailable: h.checksAvailable,
            location: h.location
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/hospitals/:id/verify-code', async (req, res) => {
    try {
        const code = String(req.body?.code || '').trim();
        const userId = String(req.body?.userId || '').trim();

        if (!/^\d{5}$/.test(code)) {
            return res.status(400).json({ error: 'Please enter a valid 5-digit numeric security code.' });
        }

        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) {
            return res.status(404).json({ error: 'Hospital not found.' });
        }

        if (!userId) {
            return res.status(401).json({ error: 'Please sign in with your official hospital email first to generate a 5-digit code.' });
        }

        const staffUser = await User.findById(userId);
        if (!staffUser || staffUser.role !== 'hospital') {
            return res.status(401).json({ error: 'Hospital staff session not found. Please log in again.' });
        }

        if (String(staffUser.hospitalId) !== String(hospital._id)) {
            return res.status(403).json({
                error: `This code was generated for ${staffUser.hospitalName || 'another hospital'}, not ${hospital.name}.`
            });
        }

        if (
            !staffUser.sessionAccessCode ||
            staffUser.sessionAccessCode !== code ||
            !staffUser.sessionCodeExpiresAt ||
            new Date(staffUser.sessionCodeExpiresAt) < new Date()
        ) {
            return res.status(401).json({
                error: 'Invalid or expired 5-digit code. Sign in again to generate a fresh code.'
            });
        }

        staffUser.sessionAccessCode = '';
        staffUser.sessionCodeExpiresAt = null;
        await staffUser.save();

        res.json({
            verified: true,
            message: `Access granted to ${hospital.name} workspace.`,
            hospital: {
                _id: hospital._id,
                name: hospital.name,
                area: hospital.area,
                address: hospital.address,
                phoneNumber: hospital.phoneNumber,
                email: hospital.email,
                leadDoctor: hospital.leadDoctor,
                doctors: hospital.doctors,
                totalBeds: hospital.totalBeds,
                availableBeds: hospital.availableBeds,
                icuBedsAvailable: hospital.icuBedsAvailable,
                operationTheatres: hospital.operationTheatres,
                diagnostics24x7: hospital.diagnostics24x7,
                specializations: hospital.specializations,
                facilities: hospital.facilities,
                checksAvailable: hospital.checksAvailable,
                location: hospital.location
            }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Add / Free / Update Bed Counts
app.post('/api/hospitals/:id/reserve-bed', async (req, res) => {
    try {
        const { wardType = 'Emergency', action = 'reserve', count = 1, setAvailableBeds, setIcuBeds, otStatus } = req.body || {};
        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) {
            return res.status(404).json({ error: 'Hospital not found.' });
        }

        const qty = Math.max(1, Number(count || 1));
        const updates = {};

        if (action === 'update-counts') {
            if (setAvailableBeds !== undefined && !Number.isNaN(Number(setAvailableBeds))) {
                updates.availableBeds = Math.max(0, Number(setAvailableBeds));
            }
            if (setIcuBeds !== undefined && !Number.isNaN(Number(setIcuBeds))) {
                updates.icuBedsAvailable = Math.max(0, Number(setIcuBeds));
            }
            if (otStatus) {
                updates.operationTheatres = String(otStatus).trim();
            }
        } else if (action === 'release') {
            if (wardType === 'ICU') {
                updates.icuBedsAvailable = (hospital.icuBedsAvailable || 0) + qty;
            } else {
                const maxBeds = Number(hospital.totalBeds) || 9999;
                updates.availableBeds = Math.min(maxBeds, (hospital.availableBeds || 0) + qty);
            }
        } else {
            if (wardType === 'ICU') {
                if ((hospital.icuBedsAvailable || 0) < qty) {
                    return res.status(400).json({ error: `Not enough ICU beds available at ${hospital.name}.` });
                }
                updates.icuBedsAvailable = (hospital.icuBedsAvailable || 0) - qty;
            } else {
                if ((hospital.availableBeds || 0) < qty) {
                    return res.status(400).json({ error: `Not enough available beds at ${hospital.name}.` });
                }
                updates.availableBeds = (hospital.availableBeds || 0) - qty;
            }
        }

        const updatedHospital = await Hospital.findByIdAndUpdate(
            req.params.id,
            { $set: updates },
            { returnDocument: 'after' }
        );

        res.json({
            message: action === 'update-counts'
                ? `Updated bed & OT status for ${updatedHospital.name}.`
                : action === 'release'
                    ? `Added +${qty} available bed(s) at ${updatedHospital.name}.`
                    : `Decreased available bed(s) by ${qty} at ${updatedHospital.name}.`,
            hospital: updatedHospital
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// Register / Admit Patient directly from Hospital Workspace
app.post('/api/hospitals/:id/admit-patient', async (req, res) => {
    try {
        const {
            patientName,
            phoneNumber,
            emergencyType,
            symptoms,
            address,
            priorityScore,
            wardType = 'Emergency',
            attendingDoctor,
            diagnosticOrder
        } = req.body;

        const hospital = await Hospital.findById(req.params.id);
        if (!hospital) {
            return res.status(404).json({ error: 'Hospital not found.' });
        }

        const cleanName = String(patientName || '').trim();
        const cleanPhone = String(phoneNumber || '').trim();
        const cleanAddress = String(address || hospital.address).trim();

        if (!cleanName || !cleanPhone) {
            return res.status(400).json({ error: 'Patient name and phone number are required.' });
        }

        let location = hospital.location || null;
        if (address && String(address).trim() !== hospital.address) {
            const geocoded = await getCoordinatesFromAddress(address);
            if (geocoded) location = geocoded;
        }
        if (!location) {
            location = { lat: 12.9416, lng: 77.5754 };
        }

        const summaryParts = [
            `Ward: ${wardType}`,
            attendingDoctor ? `Doctor: ${attendingDoctor}` : '',
            diagnosticOrder ? `Diagnostics Ordered: ${diagnosticOrder}` : '',
            symptoms ? `Notes: ${symptoms}` : ''
        ].filter(Boolean);

        const patientRecord = new Request({
            patientName: cleanName,
            phoneNumber: cleanPhone,
            emergencyType: emergencyType || `${wardType} Admission`,
            symptoms: summaryParts.join(' | '),
            address: cleanAddress,
            priorityScore: Number(priorityScore || 80),
            location,
            assignedHospital: hospital.name,
            status: 'Admitted'
        });
        await patientRecord.save();

        const bedUpdates = {};
        if (wardType === 'ICU' && (hospital.icuBedsAvailable || 0) > 0) {
            bedUpdates.icuBedsAvailable = hospital.icuBedsAvailable - 1;
        } else if ((hospital.availableBeds || 0) > 0) {
            bedUpdates.availableBeds = hospital.availableBeds - 1;
        }

        const updatedHospital = Object.keys(bedUpdates).length > 0
            ? await Hospital.findByIdAndUpdate(hospital._id, { $set: bedUpdates }, { returnDocument: 'after' })
            : hospital;

        broadcastRequestUpdate(patientRecord);
        res.status(201).json({
            message: `Registered & admitted ${cleanName} under ${hospital.name} (${wardType}).`,
            patient: patientRecord,
            hospital: updatedHospital
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

app.post('/api/hospitals/:id/book', async (req, res) => {
    try {
        const { phoneNumber } = req.body || {};
        const hospital = await Hospital.findOneAndUpdate(
            { _id: req.params.id, availableBeds: { $gt: 0 } },
            { $inc: { availableBeds: -1 } },
            { returnDocument: 'after' }
        );

        if (!hospital) {
            return res.status(400).json({ error: "Hospital not found or no beds available." });
        }

        if (phoneNumber) {
            const updatedReq = await Request.findOneAndUpdate(
                { phoneNumber: String(phoneNumber).trim() },
                { $set: { assignedHospital: hospital.name } },
                { sort: { createdAt: -1 }, returnDocument: 'after' }
            );
            if (updatedReq) broadcastRequestUpdate(updatedReq);
        }

        res.json({
            message: `Bed reserved at ${hospital.name}!`,
            hospital
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// ==========================================
// 8. API ROUTE: EXACT GOOGLE MAPS TRAFFIC ETA
// ==========================================
app.get('/api/route-eta', async (req, res) => {
    const { origin, destination } = req.query;
    if (!origin || !destination) {
        return res.status(400).json({ error: 'origin and destination are required' });
    }

    const apiKey = process.env.GOOGLE_MAPS_API_KEY;
    if (!apiKey) {
        return res.status(503).json({ error: 'GOOGLE_MAPS_API_KEY not configured' });
    }

    function parseTarget(str) {
        const match = String(str).trim().match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
        if (match) {
            return {
                location: {
                    latLng: {
                        latitude: Number(match[1]),
                        longitude: Number(match[2])
                    }
                }
            };
        }
        return { address: String(str).trim() };
    }

    try {
        const googleRes = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'X-Goog-Api-Key': apiKey,
                'X-Goog-FieldMask': 'routes.duration,routes.distanceMeters'
            },
            body: JSON.stringify({
                origin: parseTarget(origin),
                destination: parseTarget(destination),
                travelMode: 'DRIVE',
                routingPreference: 'TRAFFIC_AWARE'
            })
        });

        const data = await googleRes.json();
        const route = data.routes?.[0];
        if (!googleRes.ok || !route) {
            return res.status(502).json({
                error: data.error?.message || 'Unable to compute Google Maps route ETA'
            });
        }

        const durationSeconds = Number(String(route.duration || '0s').replace('s', ''));
        const distanceMeters = Number(route.distanceMeters || 0);

        return res.json({
            etaMinutes: Math.max(1, Math.round(durationSeconds / 60)),
            distanceKm: (distanceMeters / 1000).toFixed(1),
            source: 'google_routes_traffic'
        });
    } catch (err) {
        return res.status(500).json({ error: err.message || 'Route ETA fetch failed' });
    }
});

app.use((err, req, res, next) => {
    if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
            return res.status(400).json({ error: 'Uploaded file is too large. Please upload a file under the size limit.' });
        }
        return res.status(400).json({ error: err.message });
    }
    next(err);
});

// Basic test route
app.get('/', (req, res) => {
    res.send("LifeFlow Backend Server with Max-Heap is Running!");
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});