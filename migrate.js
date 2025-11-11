/**
 * migrate.js
 * Migrasi dokumen dari MongoDB -> MySQL
 * Menyimpan seluruh field `geometry` ke kolom geometry (JSON/LONGTEXT).
 *
 * Fitur:
 * - Bulk insert (BATCH_SIZE)
 * - Progress logging ke progress.log
 * - Checkpoint otomatis (checkpoint.txt) menggunakan _id (ObjectId hex)
 * - Resume otomatis jika restart
 * - Graceful shutdown (SIGINT / SIGTERM)
 */

const {
    MongoClient,
    ObjectId
} = require('mongodb');
const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');

// ====== CONFIGURATION ======
const mongoUrl = 'mongodb://localhost:27017'; // ganti sesuai env
const mongoDbName = 'geo-location'; // ganti sesuai env
const mongoCollection = 'location'; // ganti sesuai env

const mysqlConfig = {
    host: 'localhost',
    user: 'root',
    password: '',
    database: 'ivo-data-group',
    // port: 3306
};

// Bulk insert size — adjust sesuai RAM dan MySQL capacity (2000-5000 disarankan untuk dataset besar)
const BATCH_SIZE = 2000;

// File paths
const PROGRESS_FILE = path.join(__dirname, 'progress.log');
const CHECKPOINT_FILE = path.join(__dirname, 'checkpoint.txt');

// ====== Helpers ======
function logProgress(msg) {
    const time = new Date().toISOString();
    const line = `[${time}] ${msg}`;
    console.log(line);
    try {
        fs.appendFileSync(PROGRESS_FILE, line + '\n');
    } catch (e) {
        console.error('Failed to write progress file:', e.message);
    }
}

function saveCheckpointHex(hexId) {
    try {
        fs.writeFileSync(CHECKPOINT_FILE, hexId);
    } catch (e) {
        logProgress('Failed to write checkpoint: ' + e.message);
    }
}

function loadCheckpointHex() {
    try {
        if (fs.existsSync(CHECKPOINT_FILE)) {
            const txt = fs.readFileSync(CHECKPOINT_FILE, 'utf-8').trim();
            if (txt) return txt;
        }
    } catch (e) {
        logProgress('Failed to read checkpoint: ' + e.message);
    }
    return null;
}

// ====== Migration ======
let stopRequested = false;
process.on('SIGINT', () => {
    logProgress('SIGINT received — will stop after current batch.');
    stopRequested = true;
});
process.on('SIGTERM', () => {
    logProgress('SIGTERM received — will stop after current batch.');
    stopRequested = true;
});

async function migrate() {
    const mongoClient = new MongoClient(mongoUrl);
    let mysqlConn;

    try {
        await mongoClient.connect();
        logProgress('Connected to MongoDB');

        mysqlConn = await mysql.createConnection(mysqlConfig);
        logProgress('Connected to MySQL');

        const db = mongoClient.db(mongoDbName);
        const col = db.collection(mongoCollection);

        // Load checkpoint if ada
        const checkpointHex = loadCheckpointHex();
        const query = checkpointHex ? {
            _id: {
                $gt: new  ObjectId(checkpointHex)
            }
        } : {};
        const totalToProcess = await col.countDocuments(query);
        logProgress(`Total documents to process (from checkpoint): ${totalToProcess}`);

        const cursor = col.find(query).sort({
            _id: 1
        });

        let batch = [];
        let processed = 0;
        let lastProcessedIdHex = checkpointHex || null;

while (await cursor.hasNext()) {
    if (stopRequested) {
        logProgress('Stop requested — breaking main loop.');
        break;
    }

    const doc = await cursor.next();
    const currentId = doc._id.toHexString();

    // Skip jika ID tidak lebih besar dari checkpoint
    if (lastProcessedIdHex && currentId <= lastProcessedIdHex) {
        logProgress(`⚠️  Skipping duplicate or old ID: ${currentId}`);
        continue;
    }

    const props = doc.properties || {};
    const geometry = doc.geometry || null;

    const row = [
        props.Keterangan ?? null,
        props.FID_1 ?? null,
        props.PROVINSI ?? null,
        props.KABKOT ?? null,
        props.KECAMATAN ?? null,
        props.DESA ?? null,
        props.IDDESA ?? null,
        JSON.stringify(geometry)
    ];

    batch.push(row);
    processed++;
    lastProcessedIdHex = currentId;

    // batch insert
    if (batch.length >= BATCH_SIZE) {
        const inserted = await insertBatch(mysqlConn, batch);
        if (inserted) {
            saveCheckpointHex(lastProcessedIdHex);
            logProgress(`✅ Batch inserted. Total processed: ${processed}`);
        } else {
            logProgress(`❌ Batch insert failed at ID: ${lastProcessedIdHex}`);
        }
        batch = [];
    }
}

        
        // Insert remaining
        if (batch.length > 0) {
            await insertBatch(mysqlConn, batch);
            if (lastProcessedIdHex) saveCheckpointHex(lastProcessedIdHex);
            logProgress(`Final batch inserted. Total processed: ${processed}`);
            batch = [];
        }

        if (!stopRequested) {
            logProgress('Migration finished successfully.');
            // Hapus checkpoint karena selesai
            try {
                if (fs.existsSync(CHECKPOINT_FILE)) fs.unlinkSync(CHECKPOINT_FILE);
            } catch (e) {}
        } else {
            logProgress('Migration stopped by request. You can resume later.');
        }
    } catch (err) {
        logProgress('Error: ' + (err && err.message ? err.message : String(err)));
        console.error(err);
        throw err;
    } finally {
        try {
            await mongoClient.close();
        } catch (e) {}
        try {
            if (mysqlConn) await mysqlConn.end();
        } catch (e) {}
        logProgress('Connections closed.');
    }
}

async function insertBatch(conn, batch) {
    const placeholders = batch.map(() => '(?, ?, ?, ?, ?, ?, ?, ?)').join(',');
    const flat = batch.flat();
    const sql = `INSERT INTO data_koordinat (keterangan, fid_1, provinsi, kabkot, kecamatan, desa, iddesa, geometry) VALUES ${placeholders}`;
    try {
        await conn.execute(sql, flat);
        return true;
    } catch (err) {
        logProgress('❌ Batch insert error: ' + err.message);
        return false;
    }
}


// Run
migrate().catch(err => {
    console.error('Fatal error in migrate():', err);
});
