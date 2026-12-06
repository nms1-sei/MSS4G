const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');

const router = express.Router();
const DB_FILE = path.join(__dirname, 'database.json');

// Middlewares khusus untuk router ini
router.use(cors());
router.use(bodyParser.json({ limit: '50mb' }));
router.use(bodyParser.urlencoded({ extended: true, limit: '50mb' }));

// Menyajikan file static/frontend jika ada di folder internal
router.use(express.static(__dirname));

// 24 Standard Column Keys
const COLUMN_KEYS = [
    "NO", "Tiket ID", "Site ID", "Site Name", "Cluster", "Scope", 
    "Status Tiket", "Type Battery", "Date Start", "MOUNT", "Week Open", 
    "Tiket Aging", "Actual Online", "Week Close", "Sumber Masalah", "Teknisi", 
    "Hp", "Tgl Visit", "Status Visit", "Action", "Noted", 
    "Document Control", "Link Dokumentasi", "Keterangan"
];

// Initial default data jika database.json belum ada
const DEFAULT_INITIAL_DATA = [
    {
        "NO": 1,
        "Tiket ID": "PM-2026-001",
        "Site ID": "JKT-012",
        "Site Name": "Monas Micro",
        "Cluster": "Jakarta Pusat",
        "Scope": "POWER",
        "Status Tiket": "Open",
        "Type Battery": "Lithium 100Ah",
        "Date Start": "2026-10-25",
        "MOUNT": "October",
        "Week Open": "W4",
        "Tiket Aging": 8,
        "Actual Online": "",
        "Week Close": "",
        "Sumber Masalah": "Battery Degraded",
        "Teknisi": "Budi Santoso",
        "Hp": "081234567890",
        "Tgl Visit": "2026-10-26",
        "Status Visit": "Visited",
        "Action": "Check & Replace Cell",
        "Noted": "Menunggu unit cadangan",
        "Document Control": "DC-JKT-01",
        "Link Dokumentasi": "https://drive.google.com",
        "Keterangan": "Prioritas Tinggi"
    }
];

// Helper: Read database from JSON file
function readDatabase() {
    try {
        if (!fs.existsSync(DB_FILE)) {
            writeDatabase(DEFAULT_INITIAL_DATA);
            return DEFAULT_INITIAL_DATA;
        }
        const data = fs.readFileSync(DB_FILE, 'utf8');
        return JSON.parse(data);
    } catch (err) {
        console.error("Error reading database file:", err);
        return [];
    }
}

// Helper: Write database to JSON file
function writeDatabase(data) {
    try {
        // Reindex NO column
        const reindexed = data.map((item, idx) => ({
            ...item,
            NO: idx + 1
        }));
        fs.writeFileSync(DB_FILE, JSON.stringify(reindexed, null, 2), 'utf8');
        return reindexed;
    } catch (err) {
        console.error("Error writing database file:", err);
        throw err;
    }
}

// REST API Endpoints

// 1. Get All Tickets
router.get('/api/tickets', (req, res) => {
    const db = readDatabase();
    res.json({ success: true, data: db });
});

// 2. Add or Update Single Ticket (Upsert)
router.post('/api/tickets', (req, res) => {
    try {
        const newRecord = req.body;
        if (!newRecord['Tiket ID']) {
            return res.status(400).json({ success: false, message: 'Tiket ID wajib diisi!' });
        }

        let db = readDatabase();
        const existingIdx = db.findIndex(
            item => String(item['Tiket ID']).toLowerCase() === String(newRecord['Tiket ID']).toLowerCase()
        );

        if (existingIdx !== -1) {
            db[existingIdx] = { ...db[existingIdx], ...newRecord };
        } else {
            db.push(newRecord);
        }

        const updatedDb = writeDatabase(db);
        res.json({ success: true, message: 'Data tiket berhasil disimpan ke server PC!', data: updatedDb });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Gagal menyimpan data ke server.' });
    }
});

// 3. Bulk Upload Tickets (Upsert Array)
router.post('/api/tickets/bulk', (req, res) => {
    try {
        const { records } = req.body;
        if (!Array.isArray(records)) {
            return res.status(400).json({ success: false, message: 'Format data tidak valid.' });
        }

        let db = readDatabase();
        let addedCount = 0;
        let updatedCount = 0;

        records.forEach(row => {
            const tiketID = String(row['Tiket ID'] || '').trim();
            if (!tiketID) return;

            const existingIdx = db.findIndex(
                item => String(item['Tiket ID']).toLowerCase() === tiketID.toLowerCase()
            );

            if (existingIdx !== -1) {
                db[existingIdx] = { ...db[existingIdx], ...row, "Tiket ID": tiketID };
                updatedCount++;
            } else {
                db.push({ ...row, "Tiket ID": tiketID });
                addedCount++;
            }
        });

        const updatedDb = writeDatabase(db);
        res.json({
            success: true,
            message: `Bulk upload berhasil di simpan ke server! (${addedCount} data baru, ${updatedCount} diperbarui)`,
            data: updatedDb
        });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Gagal melakukan bulk upload.' });
    }
});

// 4. Delete Ticket by Tiket ID
router.delete('/api/tickets/:tiketId', (req, res) => {
    try {
        const { tiketId } = req.params;
        let db = readDatabase();
        const initialLength = db.length;
        
        db = db.filter(item => String(item['Tiket ID']).toLowerCase() !== String(tiketId).toLowerCase());

        if (db.length === initialLength) {
            return res.status(404).json({ success: false, message: 'Tiket ID tidak ditemukan.' });
        }

        const updatedDb = writeDatabase(db);
        res.json({ success: true, message: `Tiket ID ${tiketId} berhasil dihapus dari server PC!`, data: updatedDb });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Gagal menghapus data dari server.' });
    }
});

// 5. Reset Database to Default
router.post('/api/tickets/reset', (req, res) => {
    try {
        const updatedDb = writeDatabase(DEFAULT_INITIAL_DATA);
        res.json({ success: true, message: 'Database server berhasil direset!', data: updatedDb });
    } catch (err) {
        res.status(500).json({ success: false, message: 'Gagal mereset database.' });
    }
});

// Route penanganan halaman utama folder ticket
router.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'ticket.html'));
});

// Export router agar bisa di-import oleh server.js utama
module.exports = router;