const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

// Inisialisasi Express Router
const router = express.Router();
const DB_FILE = path.join(__dirname, 'database_pm.json');

// Middlewares khusus untuk router ini
router.use(cors());
router.use(express.json({ limit: '50mb' }));

// Menyajikan file static/frontend khusus folder pm
router.use(express.static(__dirname));

// Load Database dari File Lokal
function readDB() {
    if (!fs.existsSync(DB_FILE)) {
        fs.writeFileSync(DB_FILE, JSON.stringify([], null, 2));
    }
    try {
        const raw = fs.readFileSync(DB_FILE, 'utf8');
        return JSON.parse(raw);
    } catch (err) {
        return [];
    }
}

// Simpan Database ke File Lokal PC
function writeDB(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// REST API Endpoints

// 1. Get All Sites
router.get('/api/sites', (req, res) => {
    const data = readDB();
    res.json(data);
});

// Helper Pengecekan Kesamaan Site (Mendukung site_id dan siteId)
function isSameSite(s, item) {
    const sId = (s.site_id || s.siteId || '').toString().toLowerCase();
    const itemId = (item.site_id || item.siteId || '').toString().toLowerCase();
    
    const sPeriode = (s.periode_pm || s.periodePM || 'PM1').toString().toLowerCase();
    const itemPeriode = (item.periode_pm || item.periodePM || 'PM1').toString().toLowerCase();

    // Jika memiliki ID unik angka
    if (s.id && item.id && s.id == item.id) return true;

    return sId === itemId && sPeriode === itemPeriode;
}

// 2. Add / Update (Upsert) Single Site
router.post('/api/sites', (req, res) => {
    let db = readDB();
    const item = req.body;
    
    if (!item) return res.status(400).json({ success: false, message: "Data kosong" });

    const idx = db.findIndex(s => isSameSite(s, item));
    
    if (idx >= 0) {
        db[idx] = { ...db[idx], ...item };
    } else {
        if (!item.id) item.id = Date.now();
        item.no = db.length + 1;
        db.push(item);
    }
    
    writeDB(db);
    res.json({ success: true, count: db.length });
});

// 3. Bulk Upload Upsert
router.post('/api/sites/bulk', (req, res) => {
    let db = readDB();
    const items = req.body;
    
    if (!Array.isArray(items)) {
        return res.status(400).json({ success: false, message: "Format data harus array" });
    }

    const validItems = items.filter(item => {
        const sId = (item.site_id || item.siteId || '').toString().trim();
        return sId !== '' && sId !== '-';
    });

    validItems.forEach((item, index) => {
        const idx = db.findIndex(s => isSameSite(s, item));
        if (idx >= 0) {
            db[idx] = { ...db[idx], ...item };
        } else {
            if (!item.id) item.id = Date.now() + index;
            item.no = db.length + 1;
            db.push(item);
        }
    });

    writeDB(db);
    res.json({ success: true, count: validItems.length });
});

// 4. Delete Site
router.delete('/api/sites/:siteId/:periodePM', (req, res) => {
    let db = readDB();
    const { siteId, periodePM } = req.params;
    
    db = db.filter(s => {
        const sId = (s.site_id || s.siteId || '').toString().trim();
        const sPeriode = (s.periode_pm || s.periodePM || 'PM1').toString().trim();
        
        if (siteId === '-') {
            return !(sId === '' || sId === '-');
        }
        return !(sId === siteId && sPeriode === periodePM);
    });

    writeDB(db);
    res.json({ success: true });
});

// Route penanganan halaman utama folder pm
router.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'pm.html'));
});

// Export router agar bisa di-import oleh server.js utama
module.exports = router;