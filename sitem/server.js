const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');

// Inisialisasi Express Router
const router = express.Router();
const DB_FILE = path.join(__dirname, 'database.json');

// Middlewares khusus untuk router ini
router.use(cors());
router.use(express.json({ limit: '50mb' }));
router.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Menyajikan file static/frontend khusus folder sitem
router.use(express.static(__dirname));

// Helper: Read JSON Database file safely
function readDatabase() {
    try {
        if (!fs.existsSync(DB_FILE)) {
            fs.writeFileSync(DB_FILE, JSON.stringify([], null, 2), 'utf8');
            return [];
        }
        const rawData = fs.readFileSync(DB_FILE, 'utf8');
        return JSON.parse(rawData || '[]');
    } catch (err) {
        console.error("Error reading database file:", err);
        return [];
    }
}

// Helper: Save Data to JSON Database file
function saveDatabase(data) {
    try {
        fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf8');
        return true;
    } catch (err) {
        console.error("Error writing database file:", err);
        return false;
    }
}

// =========================================================================
// REST API ENDPOINTS
// =========================================================================

// 1. Check Server Health Status
router.get('/api/status', (req, res) => {
    res.json({
        success: true,
        message: 'Server Node.js Aktif',
        timestamp: new Date().toISOString()
    });
});

// 2. GET All Sites
router.get('/api/sites', (req, res) => {
    const sites = readDatabase();
    res.json({ success: true, count: sites.length, data: sites });
});

// 3. POST Add or Edit Single Site
router.post('/api/sites', (req, res) => {
    const newSite = req.body;
    if (!newSite || !newSite.site_id) {
        return res.status(400).json({ success: false, message: 'Site ID wajib diisi!' });
    }

    let sites = readDatabase();
    const existingIndex = sites.findIndex(s => String(s.site_id).toLowerCase() === String(newSite.site_id).toLowerCase());

    if (existingIndex >= 0) {
        // Update data jika Site ID sudah ada
        sites[existingIndex] = { ...sites[existingIndex], ...newSite };
    } else {
        // Tambahkan ke paling atas jika site baru
        sites.unshift(newSite);
    }

    if (saveDatabase(sites)) {
        res.json({ success: true, message: 'Data site berhasil disimpan di server!', data: newSite });
    } else {
        res.status(500).json({ success: false, message: 'Gagal menyimpan data ke file server.' });
    }
});

// 4. POST Bulk Import Sites (Excel/CSV Batch)
router.post('/api/sites/bulk', (req, res) => {
    const { sites: newSitesArray } = req.body;

    if (!Array.isArray(newSitesArray) || newSitesArray.length === 0) {
        return res.status(400).json({ success: false, message: 'Data bulk tidak valid atau kosong.' });
    }

    let currentSites = readDatabase();
    const siteMap = new Map();

    // Masukkan site eksisting ke Map
    currentSites.forEach(s => {
        if (s.site_id) siteMap.set(String(s.site_id).toLowerCase(), s);
    });

    // Overwrite / Tambahkan data dari bulk excel baru
    let importedCount = 0;
    newSitesArray.forEach(site => {
        if (site.site_id) {
            siteMap.set(String(site.site_id).toLowerCase(), site);
            importedCount++;
        }
    });

    const updatedSitesList = Array.from(siteMap.values());

    if (saveDatabase(updatedSitesList)) {
        res.json({ 
            success: true, 
            message: `Berhasil mengunggah ${importedCount} data site ke server PC!`, 
            total: updatedSitesList.length 
        });
    } else {
        res.status(500).json({ success: false, message: 'Gagal menyimpan bulk data ke server.' });
    }
});

// 5. DELETE Single Site by ID
router.delete('/api/sites/:siteId', (req, res) => {
    const { siteId } = req.params;
    let sites = readDatabase();
    
    const initialLength = sites.length;
    sites = sites.filter(s => String(s.site_id).toLowerCase() !== String(siteId).toLowerCase());

    if (sites.length === initialLength) {
        return res.status(404).json({ success: false, message: 'Site ID tidak ditemukan.' });
    }

    if (saveDatabase(sites)) {
        res.json({ success: true, message: `Site ${siteId} berhasil dihapus dari server.` });
    } else {
        res.status(500).json({ success: false, message: 'Gagal menghapus data dari server.' });
    }
});

// 6. DELETE Clear All Sites
router.delete('/api/sites', (req, res) => {
    if (saveDatabase([])) {
        res.json({ success: true, message: 'Seluruh database server berhasil dikosongkan.' });
    } else {
        res.status(500).json({ success: false, message: 'Gagal mengosongkan database server.' });
    }
});

// Route halaman utama folder sitem
router.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'sitem.html'));
});

// Export router agar bisa di-import oleh server.js utama
module.exports = router;