const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3001;

// =========================================================================
// MIDDLEWARES UTAMA
// =========================================================================
app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// =========================================================================
// IMPORT ROUTER DARI MASING-MASING SUB-FOLDER
// =========================================================================
const kebersihanRouter = require('./kebersihan/server.js');
const kebersihan2Router = require('./kebersihan2/router.js');
const kpiRouter = require('./kpi/server.js');
const pmRouter = require('./pm/server.js');
const sitemRouter = require('./sitem/server.js');
const ticketRouter = require('./ticket/server.js');
const ttcmRouter = require('./TTCM/server.js');

// =========================================================================
// REGISTRASI ROUTE PREFIX
// =========================================================================
app.use('/kebersihan', kebersihanRouter);
app.use('/kebersihan2', kebersihan2Router);
app.use('/kpi', kpiRouter);
app.use('/pm', pmRouter);
app.use('/sitem', sitemRouter);
app.use('/ticket', ticketRouter);
app.use('/ttcm', ttcmRouter);

// Menyajikan folder static di seluruh direktori (setelah router prefix)
app.use(express.static(__dirname));

// =========================================================================
// ROUTE HALAMAN UTAMA (DASHBOARD INDEX)
// =========================================================================
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// =========================================================================
// MENJALANKAN SERVER
// =========================================================================
app.listen(PORT, '0.0.0.0', () => {
    console.log(`===================================================`);
    console.log(`🚀 DASHBOARD ALL SERVER BERHASIL DIJALANKAN!`);
    console.log(`---------------------------------------------------`);
    console.log(`💻 Akses Laptop Ini : http://localhost:${PORT}`);
    console.log(`===================================================`);
});