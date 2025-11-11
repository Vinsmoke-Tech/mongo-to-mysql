# 🧩 MongoDB → MySQL Migration Tool

Script Node.js ini digunakan untuk melakukan **migrasi data dari MongoDB ke MySQL**, termasuk konversi field `geometry` (GeoJSON) menjadi koordinat (`POINT`) MySQL.

Mendukung:
- ✅ Batch insert
- ✅ Resume dari checkpoint
- ✅ Background mode pakai PM2 (ecosystem.config.js)
- ✅ Log progres real-time dan error terpisah

---

## 🚀 Fitur

- 🔁 Migrasi ribuan dokumen dalam batch (misal 2000/batch)
- 🧭 Otomatis konversi `geometry.coordinates` ke format MySQL
- 💾 Checkpoint otomatis (resume dari terakhir jika proses berhenti)
- ⚙️ PM2 background management
- 📜 Logging otomatis ke file `logs/`

---

2️⃣ Install dependency 
npm install


3️⃣ Buat file .env 

MONGO_URI=mongodb://localhost:27017/nama_database
MONGO_COLLECTION=nama_collection

MYSQL_HOST=localhost
MYSQL_USER=root
MYSQL_PASSWORD=password
MYSQL_DATABASE=nama_database_mysql

BATCH_SIZE=2000

⚙️ Konfigurasi PM2

module.exports = {
  apps: [
    {
      name: "mongo-to-mysql",
      script: "./migrate.js",
      watch: false,
      autorestart: false,
      env: {
        NODE_ENV: "production",
      },
      error_file: "./logs/mongo-to-mysql-error.log",
      out_file: "./logs/mongo-to-mysql-out.log",
      time: true,
    },
  ],
};

📄 Penjelasan:

autorestart: false → supaya tidak looping setelah migrasi selesai

error_file & out_file → otomatis buat log file

time: true → timestamp setiap log


▶️ Menjalankan Migrasi
🔹 Jalankan manual (tanpa PM2)
node migrate.js

🔹 Jalankan background pakai PM2
    pm2 start ecosystem.config.js

🔹 Cek status
    pm2 list

🔹 Lihat log
    pm2 logs mongo-to-mysql

🔹 Stop & hapus proses
    pm2 stop mongo-to-mysql && pm2 delete mongo-to-mysql
