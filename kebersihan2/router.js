const express = require('express');
const router = express.Router();
const multer = require('multer');
const xlsx = require('xlsx');
const path = require('path');
const fs = require('fs');

const DATA_FILE = path.join(__dirname, 'sites.json');
const UPLOAD_DIR = path.join(__dirname, '../uploads/kebersihan2');

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const initialSeed = [
  { id: '1', siteId: 'PAP0029', siteName: 'TOTOBERI', opsel: 'TELKOMSEL', konsorsium: 'LA-HW-SEI', provinsi: 'PAPUA TENGAH', kabKota: 'NABIRE', kecamatan: 'WAPOGA', kebersihan: 'Belum dibersihkan', tanggalDibersihkan: '', rumput: 'Perlu Babat (> 10 cm)', catatan: '', fotoBefore: '', fotoAfter: '' },
  { id: '2', siteId: 'PAP0030', siteName: 'SAMANUI', opsel: 'TELKOMSEL', konsorsium: 'LA-HW-SEI', provinsi: 'PAPUA TENGAH', kabKota: 'NABIRE', kecamatan: 'WAPOGA', kebersihan: 'Belum dibersihkan', tanggalDibersihkan: '', rumput: 'Semak Tinggi / Overgrowth', catatan: '', fotoBefore: '', fotoAfter: '' },
  { id: '3', siteId: 'PAP0063', siteName: 'KOROMBOBI', opsel: 'TELKOMSEL', konsorsium: 'LA-HW-SEI', provinsi: 'PAPUA', kabKota: 'KEPULAUAN YAPEN', kecamatan: 'YAPEN TIMUR', kebersihan: 'Sudah di bersihkan', tanggalDibersihkan: '2026-12-04', rumput: 'Rapi (≤ 5 cm)', catatan: '', fotoBefore: '', fotoAfter: '' }
];

function getTodayStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function normalizeDateStr(val) {
  if (!val) return '';
  const str = String(val).trim();
  if (!str || str === '-') return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
  const parsed = new Date(str);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
}

function normalizeStatus(val) {
  return String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function readStore() {
  try {
    if (!fs.existsSync(DATA_FILE)) {
      const store = { sites: initialSeed, dailyLogs: [] };
      fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
      return store;
    }
    const raw = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8') || '{}');
    if (Array.isArray(raw)) {
      return { sites: raw, dailyLogs: [] };
    }
    return {
      sites: Array.isArray(raw.sites) ? raw.sites : initialSeed,
      dailyLogs: Array.isArray(raw.dailyLogs) ? raw.dailyLogs : []
    };
  } catch (err) {
    console.error('Error readStore:', err);
    return { sites: initialSeed, dailyLogs: [] };
  }
}

function writeStore(store) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function deleteUploadFileIfExists(photoUrl) {
  if (!photoUrl || typeof photoUrl !== 'string') return;
  const marker = '/kebersihan2/uploads/';
  const idx = photoUrl.indexOf(marker);
  if (idx === -1) return;
  const filename = path.basename(photoUrl.slice(idx + marker.length));
  const fullPath = path.join(UPLOAD_DIR, filename);
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch (err) {
      console.error('Gagal menghapus file foto:', err);
    }
  }
}

function removePhotoFromSite(store, siteId, rawType) {
  const idx = store.sites.findIndex(s => String(s.id) === String(siteId));
  if (idx === -1) return { error: 'Site tidak ditemukan', status: 404 };

  const type = String(rawType || '').trim().toLowerCase();
  if (type === 'before') {
    deleteUploadFileIfExists(store.sites[idx].fotoBefore);
    store.sites[idx].fotoBefore = '';
  } else if (type === 'after') {
    deleteUploadFileIfExists(store.sites[idx].fotoAfter);
    store.sites[idx].fotoAfter = '';
  } else {
    return { error: 'Tipe foto tidak valid (gunakan before atau after)', status: 400 };
  }

  writeStore(store);
  return { site: store.sites[idx], status: 200 };
}

function rebuildLiveDailyLogs(store) {
  const nextLogs = [];
  (store.sites || []).forEach(site => {
    const isCleaned = normalizeStatus(site.kebersihan) === 'sudah di bersihkan';
    const validDate = normalizeDateStr(site.tanggalDibersihkan);
    if (!isCleaned || !validDate) return;

    nextLogs.push({
      date: validDate,
      id: site.id,
      siteId: site.siteId,
      siteName: site.siteName,
      kabKota: site.kabKota,
      kecamatan: site.kecamatan,
      rumput: site.rumput,
      kebersihan: site.kebersihan,
      updatedAt: new Date().toISOString()
    });
  });

  store.dailyLogs = nextLogs;
}

const photoStorage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, `${req.params.id}-${file.fieldname}-${uniqueSuffix}${path.extname(file.originalname)}`);
  }
});

const uploadPhotos = multer({ storage: photoStorage });
const uploadBulk = multer({ storage: multer.memoryStorage() });

router.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

router.use('/uploads', express.static(UPLOAD_DIR));

router.get('/api/sites/debug', (req, res) => {
  const store = readStore();
  rebuildLiveDailyLogs(store);
  res.json({
    dataFile: DATA_FILE,
    totalSites: store.sites.length,
    totalDailyLogs: store.dailyLogs.length,
    dailyLogs: store.dailyLogs
  });
});

router.get('/api/sites', (req, res) => {
  const store = readStore();
  rebuildLiveDailyLogs(store);
  res.json({
    sites: store.sites,
    dailyLogs: store.dailyLogs
  });
});

router.get('/api/sites/template', (req, res) => {
  const ws = xlsx.utils.json_to_sheet([
    {
      'SITE ID': 'PAP0071',
      'SITE NAME': 'CONTOH SITE',
      'OPSEL': 'TELKOMSEL',
      'KONSORSIUM': 'LA-HW-SEI',
      'PROVINSI': 'PAPUA',
      'KAB/KOTA': 'KEPULAUAN YAPEN',
      'KECAMATAN': 'ANGKAISERA',
      'KEBERSIHAN': 'Sudah di bersihkan',
      'TGL DIBERSIHKAN': '2026-12-03',
      'KONDISI RUMPUT': 'Rapi (≤ 5 cm)',
      'CATATAN': ''
    }
  ]);
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, ws, 'Template_Site');
  const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Disposition', 'attachment; filename="Template_Upload_Site.xlsx"');
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
});

router.get('/api/sites/export', (req, res) => {
  const store = readStore();
  const exportData = store.sites.map((s, i) => ({
    'NO': i + 1,
    'SITE ID': s.siteId,
    'SITE NAME': s.siteName,
    'OPSEL': s.opsel,
    'KONSORSIUM': s.konsorsium,
    'PROVINSI': s.provinsi,
    'KAB/KOTA': s.kabKota,
    'KECAMATAN': s.kecamatan,
    'KEBERSIHAN': s.kebersihan,
    'TGL DIBERSIHKAN': normalizeStatus(s.kebersihan) === 'sudah di bersihkan' ? (normalizeDateStr(s.tanggalDibersihkan) || '-') : '-',
    'KONDISI RUMPUT': s.rumput,
    'CATATAN': s.catatan || '-',
    'FOTO BEFORE': s.fotoBefore ? 'Ada' : 'Belum',
    'FOTO AFTER': s.fotoAfter ? 'Ada' : 'Belum'
  }));

  const ws = xlsx.utils.json_to_sheet(exportData);
  const wb = xlsx.utils.book_new();
  xlsx.utils.book_append_sheet(wb, ws, 'Data_Kebersihan_Site');
  const buffer = xlsx.write(wb, { type: 'buffer', bookType: 'xlsx' });

  res.setHeader('Content-Disposition', `attachment; filename="Export_Kebersihan_Site_${getTodayStr()}.xlsx"`);
  res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
});

router.post('/api/sites/bulk', uploadBulk.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ message: 'File tidak ditemukan' });

  const workbook = xlsx.read(req.file.buffer, { type: 'buffer' });
  const rows = xlsx.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]]);
  const store = readStore();
  let added = 0;
  let updated = 0;

  rows.forEach((row, index) => {
    const siteId = String(row['SITE ID'] || row['siteId'] || '').trim().toUpperCase();
    if (!siteId) return;

    const kebersihan = row['KEBERSIHAN'] || row['kebersihan'] || 'Belum dibersihkan';
    const rawTgl = row['TGL DIBERSIHKAN'] || row['tanggalDibersihkan'] || '';
    const tanggalDibersihkan = normalizeStatus(kebersihan) === 'sudah di bersihkan'
      ? normalizeDateStr(rawTgl)
      : '';

    const payload = {
      siteId,
      siteName: String(row['SITE NAME'] || row['siteName'] || '').toUpperCase(),
      opsel: String(row['OPSEL'] || row['opsel'] || 'TELKOMSEL').toUpperCase(),
      konsorsium: String(row['KONSORSIUM'] || row['konsorsium'] || 'LA-HW-SEI').toUpperCase(),
      provinsi: String(row['PROVINSI'] || row['provinsi'] || '').toUpperCase(),
      kabKota: String(row['KAB/KOTA'] || row['kabKota'] || '').toUpperCase(),
      kecamatan: String(row['KECAMATAN'] || row['kecamatan'] || '').toUpperCase(),
      kebersihan,
      tanggalDibersihkan,
      rumput: row['KONDISI RUMPUT'] || row['rumput'] || 'Belum Dicek',
      catatan: row['CATATAN'] || row['catatan'] || ''
    };

    const existingIdx = store.sites.findIndex(s => s.siteId === siteId);
    if (existingIdx !== -1) {
      store.sites[existingIdx] = { ...store.sites[existingIdx], ...payload };
      updated++;
    } else {
      store.sites.push({
        id: `${Date.now()}-${index}`,
        ...payload,
        fotoBefore: '',
        fotoAfter: ''
      });
      added++;
    }
  });

  rebuildLiveDailyLogs(store);
  writeStore(store);
  res.json({ message: `Selesai: ${added} site baru ditambahkan, ${updated} site diperbarui.` });
});

router.post('/api/sites', (req, res) => {
  const store = readStore();
  const kebersihan = req.body.kebersihan || 'Belum dibersihkan';
  const tanggalDibersihkan = normalizeStatus(kebersihan) === 'sudah di bersihkan'
    ? normalizeDateStr(req.body.tanggalDibersihkan)
    : '';

  const newSite = {
    id: Date.now().toString(),
    siteId: (req.body.siteId || '').toUpperCase(),
    siteName: (req.body.siteName || '').toUpperCase(),
    opsel: (req.body.opsel || 'TELKOMSEL').toUpperCase(),
    konsorsium: (req.body.konsorsium || 'LA-HW-SEI').toUpperCase(),
    provinsi: (req.body.provinsi || '').toUpperCase(),
    kabKota: (req.body.kabKota || '').toUpperCase(),
    kecamatan: (req.body.kecamatan || '').toUpperCase(),
    kebersihan,
    tanggalDibersihkan,
    rumput: req.body.rumput || 'Belum Dicek',
    catatan: req.body.catatan || '',
    fotoBefore: '',
    fotoAfter: ''
  };
  store.sites.push(newSite);
  rebuildLiveDailyLogs(store);
  writeStore(store);
  res.status(201).json(newSite);
});

router.put('/api/sites/:id', (req, res) => {
  const store = readStore();
  const idx = store.sites.findIndex(s => String(s.id) === String(req.params.id));
  if (idx === -1) return res.status(404).json({ message: 'Site tidak ditemukan' });

  const nextKebersihan = req.body.kebersihan !== undefined ? req.body.kebersihan : store.sites[idx].kebersihan;

  let nextTglDibersihkan = req.body.tanggalDibersihkan !== undefined
    ? normalizeDateStr(req.body.tanggalDibersihkan)
    : normalizeDateStr(store.sites[idx].tanggalDibersihkan);

  if (normalizeStatus(nextKebersihan) !== 'sudah di bersihkan') {
    nextTglDibersihkan = '';
  }

  let nextFotoBefore = store.sites[idx].fotoBefore;
  if (req.body.fotoBefore !== undefined) {
    if (!req.body.fotoBefore) {
      deleteUploadFileIfExists(store.sites[idx].fotoBefore);
      nextFotoBefore = '';
    } else {
      nextFotoBefore = req.body.fotoBefore;
    }
  }

  let nextFotoAfter = store.sites[idx].fotoAfter;
  if (req.body.fotoAfter !== undefined) {
    if (!req.body.fotoAfter) {
      deleteUploadFileIfExists(store.sites[idx].fotoAfter);
      nextFotoAfter = '';
    } else {
      nextFotoAfter = req.body.fotoAfter;
    }
  }

  const updatedSite = {
    ...store.sites[idx],
    ...req.body,
    kebersihan: nextKebersihan,
    tanggalDibersihkan: nextTglDibersihkan,
    fotoBefore: nextFotoBefore,
    fotoAfter: nextFotoAfter,
    siteId: req.body.siteId !== undefined ? String(req.body.siteId).toUpperCase() : store.sites[idx].siteId,
    siteName: req.body.siteName !== undefined ? String(req.body.siteName).toUpperCase() : store.sites[idx].siteName,
    opsel: req.body.opsel !== undefined ? String(req.body.opsel).toUpperCase() : store.sites[idx].opsel,
    konsorsium: req.body.konsorsium !== undefined ? String(req.body.konsorsium).toUpperCase() : store.sites[idx].konsorsium,
    provinsi: req.body.provinsi !== undefined ? String(req.body.provinsi).toUpperCase() : store.sites[idx].provinsi,
    kabKota: req.body.kabKota !== undefined ? String(req.body.kabKota).toUpperCase() : store.sites[idx].kabKota,
    kecamatan: req.body.kecamatan !== undefined ? String(req.body.kecamatan).toUpperCase() : store.sites[idx].kecamatan
  };

  store.sites[idx] = updatedSite;
  rebuildLiveDailyLogs(store);
  writeStore(store);
  res.json(updatedSite);
});

router.post('/api/sites/:id/photos', uploadPhotos.fields([
  { name: 'fotoBefore', maxCount: 1 },
  { name: 'fotoAfter', maxCount: 1 }
]), (req, res) => {
  const store = readStore();
  const idx = store.sites.findIndex(s => String(s.id) === String(req.params.id));
  if (idx === -1) return res.status(404).json({ message: 'Site tidak ditemukan' });

  if (req.files && req.files['fotoBefore']) {
    deleteUploadFileIfExists(store.sites[idx].fotoBefore);
    store.sites[idx].fotoBefore = '/kebersihan2/uploads/' + req.files['fotoBefore'][0].filename;
  }
  if (req.files && req.files['fotoAfter']) {
    deleteUploadFileIfExists(store.sites[idx].fotoAfter);
    store.sites[idx].fotoAfter = '/kebersihan2/uploads/' + req.files['fotoAfter'][0].filename;
  }
  if (req.body.catatan !== undefined) {
    store.sites[idx].catatan = req.body.catatan;
  }

  writeStore(store);
  res.json(store.sites[idx]);
});

router.delete('/api/sites/:id/photos/:type', (req, res) => {
  const store = readStore();
  const result = removePhotoFromSite(store, req.params.id, req.params.type);
  if (result.error) return res.status(result.status).json({ message: result.error });
  res.json(result.site);
});

router.post('/api/sites/:id/photos/delete', (req, res) => {
  const store = readStore();
  const type = req.body && req.body.type ? req.body.type : req.query.type;
  const result = removePhotoFromSite(store, req.params.id, type);
  if (result.error) return res.status(result.status).json({ message: result.error });
  res.json(result.site);
});

router.delete('/api/sites/:id', (req, res) => {
  const store = readStore();
  const target = store.sites.find(s => String(s.id) === String(req.params.id));
  if (target) {
    deleteUploadFileIfExists(target.fotoBefore);
    deleteUploadFileIfExists(target.fotoAfter);
  }
  store.sites = store.sites.filter(s => String(s.id) !== String(req.params.id));
  rebuildLiveDailyLogs(store);
  writeStore(store);
  res.json({ message: 'Site dihapus' });
});

module.exports = router;