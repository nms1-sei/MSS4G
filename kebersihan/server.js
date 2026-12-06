const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const multer = require('multer');
const XLSX = require('xlsx');

// Inisialisasi Express Router
const router = express.Router();

// Folder uploads internal
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
}

const DB_FILE = path.join(__dirname, 'database.json');

// Konfigurasi Multer untuk Upload File (FormData)
const upload = multer({ dest: uploadDir });

// Middlewares khusus untuk router ini
router.use(cors());
router.use(express.json({ limit: '50mb' }));
router.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Menyajikan file static/frontend khusus folder kebersihan
router.use(express.static(__dirname));

// Helper: Membaca Database
function readDatabase() {
    if (!fs.existsSync(DB_FILE)) return {};
    try {
        const content = fs.readFileSync(DB_FILE, 'utf8');
        return content ? JSON.parse(content) : {};
    } catch (err) {
        console.error("Gagal membaca database.json:", err);
        return {};
    }
}

// Helper: Menulis Database
function writeDatabase(data) {
    try {
        fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (err) {
        console.error("Gagal menulis ke database.json:", err);
        return false;
    }
}

// REST API ENDPOINTS

router.get('/api/data', (req, res) => {
    const monthKey = req.query.monthKey || 'november-2026';
    const db = readDatabase();
    res.json(db[monthKey] || null);
});

router.post('/api/data', (req, res) => {
    const { monthKey, state } = req.body;
    if (!monthKey || !state) {
        return res.status(400).json({ status: 'error', message: 'Data tidak lengkap' });
    }

    const db = readDatabase();
    db[monthKey] = state;

    if (writeDatabase(db)) {
        res.json({ status: 'success', message: 'Data berhasil disimpan.' });
    } else {
        res.status(500).json({ status: 'error', message: 'Gagal menyimpan data.' });
    }
});

router.post('/api/kebersihan-cctv/matrix', (req, res) => {
    try {
        const { monthKey, weekNumber, state } = req.body;
        if (!monthKey || !state) {
            return res.status(400).json({ status: 'error', message: 'Data state atau monthKey tidak valid' });
        }

        const db = readDatabase();
        db[monthKey] = state;

        if (writeDatabase(db)) {
            console.log(`[POST /matrix] Update W${weekNumber} untuk ${monthKey} berhasil.`);
            return res.json({ status: 'success', message: `Matrix W${weekNumber} berhasil disimpan!` });
        } else {
            return res.status(500).json({ status: 'error', message: 'Gagal menyimpan data matrix' });
        }
    } catch (err) {
        console.error("Error di /api/kebersihan-cctv/matrix:", err);
        return res.status(500).json({ status: 'error', message: err.message });
    }
});

router.post('/api/kebersihan-cctv/matrix/bulk', upload.single('file'), (req, res) => {
    try {
        const file = req.file;
        const monthKey = req.body.monthKey || 'november-2026';

        if (!file) {
            return res.status(400).json({ status: 'error', message: 'File Excel/CSV tidak ditemukan dalam payload FormData' });
        }

        console.log(`[POST /matrix/bulk] Menerima file FormData: ${file.originalname} untuk bulan ${monthKey}`);

        const workbook = XLSX.readFile(file.path);
        const jsonRows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: 0 });

        const db = readDatabase();
        let monthState = db[monthKey] || {
            weeks: [39, 40, 41, 42, 43, 44],
            startWeek: 39,
            endWeek: 44,
            kebersihanMatrix: [
                { category: 'Sudah Dibersihkan', color: 'bg-emerald-500', history: {} },
                { category: 'Belum Dibersihkan', color: 'bg-amber-500', history: {} },
                { category: 'Tidak Termonitor', color: 'bg-slate-500', history: {} }
            ],
            cctvMatrix: [
                { category: 'CCTV Online', color: 'bg-emerald-500', history: {} },
                { category: 'BLT OFF', color: 'bg-amber-500', history: {} },
                { category: 'PTZ OFF', color: 'bg-amber-500', history: {} },
                { category: 'NVR, BLT, PTZ Offline', color: 'bg-rose-500', history: {} },
                { category: '2 CCTV Offline', color: 'bg-rose-500', history: {} },
                { category: 'Site Down', color: 'bg-rose-600', history: {} }
            ],
            sites: []
        };

        jsonRows.forEach(row => {
            const getKey = (keys) => {
                for (let k of Object.keys(row)) {
                    if (keys.includes(k.trim().toUpperCase())) return parseInt(row[k]) || 0;
                }
                return 0;
            };

            const w = getKey(['WEEK', 'MINGGU', 'W']);
            if (!w) return;

            if (!monthState.weeks.includes(w)) monthState.weeks.push(w);

            if (!monthState.kebersihanMatrix[0].history) monthState.kebersihanMatrix[0].history = {};
            if (!monthState.kebersihanMatrix[1].history) monthState.kebersihanMatrix[1].history = {};
            if (!monthState.kebersihanMatrix[2].history) monthState.kebersihanMatrix[2].history = {};

            monthState.kebersihanMatrix[0].history[w] = getKey(['CLEAN', 'SUDAH DIBERSIHKAN']);
            monthState.kebersihanMatrix[1].history[w] = getKey(['DIRTY', 'BELUM DIBERSIHKAN']);
            monthState.kebersihanMatrix[2].history[w] = getKey(['UNMONITORED', 'TIDAK TERMONITOR']);

            for (let i = 0; i < 6; i++) {
                if (!monthState.cctvMatrix[i].history) monthState.cctvMatrix[i].history = {};
            }

            monthState.cctvMatrix[0].history[w] = getKey(['CCTV_ONLINE', 'CCTV ONLINE', 'ONLINE']);
            monthState.cctvMatrix[1].history[w] = getKey(['BLT_OFF', 'BLT OFF']);
            monthState.cctvMatrix[2].history[w] = getKey(['PTZ_OFF', 'PTZ OFF']);
            monthState.cctvMatrix[3].history[w] = getKey(['ALL_OFF', 'NVR_OFF', 'NVR, BLT, PTZ OFFLINE']);
            monthState.cctvMatrix[4].history[w] = getKey(['CCTV2_OFF', '2 CCTV OFFLINE']);
            monthState.cctvMatrix[5].history[w] = getKey(['SITE_DOWN', 'SITE DOWN']);
        });

        monthState.weeks.sort((a,b) => a - b);
        monthState.endWeek = Math.max(...monthState.weeks);

        db[monthKey] = monthState;

        if (fs.existsSync(file.path)) fs.unlinkSync(file.path);

        if (writeDatabase(db)) {
            return res.json({ status: 'success', message: 'Bulk matrix berhasil di-import!' });
        } else {
            return res.status(500).json({ status: 'error', message: 'Gagal menulis data ke database' });
        }

    } catch (err) {
        console.error("Error di /api/kebersihan-cctv/matrix/bulk:", err);
        return res.status(500).json({ status: 'error', message: err.message });
    }
});

// Route halaman utama folder kebersihan
router.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'kebersihan.html'));
});

// Export router agar bisa di-import oleh server.js utama
module.exports = router;