const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');

// Inisialisasi Express Router
const router = express.Router();

const DATA_DIR = path.join(__dirname, 'database_store');

// Middlewares khusus untuk router ini
router.use(cors());
router.use(express.json({ limit: '50mb' }));

// Menyajikan file static/frontend khusus folder kpi
router.use(express.static(__dirname));

// Pastikan folder database ada
if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

// Endpoint Ambil Data per Bulan
router.get('/api/sites/:month', (req, res) => {
    const month = req.params.month;
    const filePath = path.join(DATA_DIR, `${month}.json`);
    
    if (fs.existsSync(filePath)) {
        try {
            const rawData = fs.readFileSync(filePath, 'utf8');
            return res.json(JSON.parse(rawData));
        } catch (err) {
            return res.status(500).json({ error: 'Gagal membaca file data.' });
        }
    }
    return res.json([]);
});

// Endpoint Simpan Data per Bulan
router.post('/api/sites/:month', (req, res) => {
    const month = req.params.month;
    const filePath = path.join(DATA_DIR, `${month}.json`);
    
    try {
        fs.writeFileSync(filePath, JSON.stringify(req.body, null, 2), 'utf8');
        return res.json({ success: true, message: 'Data tersimpan di PC Server.' });
    } catch (err) {
        return res.status(500).json({ success: false, error: err.message });
    }
});

// Route penanganan halaman utama folder kpi
router.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'kpi.html'));
});

// Export router agar bisa di-import oleh server.js utama
module.exports = router;