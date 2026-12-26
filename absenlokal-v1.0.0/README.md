# AbsenLokal — Website Absensi & Posisi Attendance

Aplikasi web absensi tanpa server backend. Seluruh penginputan data, daftar karyawan, dan hasil rekaman tersimpan langsung di **Database Local** browser menggunakan **IndexedDB** (`AbsenLokalDB`) dengan cerminan cadangan di **localStorage**.

## Fitur Utama

1. **Posisi Attendance (Tab Utama)**
   - Kartu ringkasan real-time: Total Absen, Hadir, Terlambat, Izin, Sakit, serta Cuti / Alpha.
   - **Absen Cepat (Clock In / Clock Out)** dengan deteksi status otomatis berdasarkan batas jam tepat waktu.
   - **Distribusi Posisi Kerja** (WFO - Kantor Pusat, WFO - Cabang, WFH - Remote, Dinas Luar) dan kehadiran per divisi.
   - **Papan Posisi Attendance** yang bisa dikelompokkan berdasarkan **Status Attendance**, **Lokasi / Mode Kerja**, atau **Posisi / Jabatan**.
2. **Input Absensi**
   - Formulir lengkap (mode tambah & edit) dengan pilihan karyawan otomatis atau input manual.
   - Deteksi koordinat **GPS** dengan pemeriksaan **Anti Fake GPS & batas radius kantor (1–3 km)** serta **pratinjau kartu Attendance** secara langsung.
   - Penyimpanan **draft otomatis** saat mengetik agar data belum tersimpan tidak hilang saat refresh atau pindah tab (dan hanya dipulihkan untuk akun pemilik draft).
3. **Data & Laporan**
   - Pencarian, filter tanggal/status/posisi kerja/divisi, dan pengurutan kolom.
   - Perhitungan durasi kerja otomatis (`Clock In` → `Clock Out`).
   - Ekspor ke **CSV** (siap buka di Excel, termasuk kolom Status GPS), **JSON**, serta tampilan **Cetak Laporan**.
   - **Unduh Rekap Excel (.xlsx) Harian, Mingguan, dan Bulanan** (tanpa library eksternal) berdasarkan rentang tanggal **Dari – Sampai**: sheet **Rekap** (ringkasan status berwarna + rekap per karyawan) dan sheet detail siap cetak (freeze header, autofilter, kertas landscape).
   - **POV Lokasi Absen Terakhir User (Admin)**: peta sebaran titik GPS absen terakhir tiap pekerja dengan penanda **User** — klik penanda/daftar untuk melihat NIK, nama, waktu absen, akurasi, jarak ke kantor, dan status GPS; filter per user dan tombol **Tampilkan Semua**. Setiap user yang ditambahkan langsung masuk ke daftar **pengecekan lokasi** (status *Menunggu data GPS pertama* sampai berubah menjadi titik pin setelah absensi GPS).
4. **Database Local**
   - Status mesin penyimpanan aktif (`IndexedDB + localStorage`), jumlah data, estimasi ukuran, dan waktu sinkronisasi terakhir.
   - Manajemen Master Karyawan (tambah/hapus).
   - Backup/Restore file **JSON**, reset data terpakai (kembali ke database bersih tanpa dummy), ubah batas jam terlambat, dan **Inspeksi JSON langsung**.

## Cara Menjalankan

Tidak memerlukan instalasi `npm` atau server database eksternal:
- Cukup buka file `index.html` langsung di browser modern (Chrome, Edge, Firefox, Safari).
- Opsional: jalankan dengan `Live Server` atau `python3 -m http.server 8000` di dalam folder ini.

## Sistem Akun & Hak Akses (Admin & User)

Aplikasi mendukung 2 jenis akun yang tersimpan lokal di object store `users` (IndexedDB `AbsenLokalDB` v2 + mirror `localStorage`), dengan password ter-hash **SHA-256 + salt**:

1. **Admin**
   - Akun awal: username `admin`, password `admin123` (bisa diubah dari tab **Database Local → Ubah Password Admin**).
   - Akses penuh: semua tab (**Posisi Attendance**, **Input Absensi**, **Data & Laporan**, **Database Local**), pembuatan & reset password User, manajemen karyawan, ekspor CSV/JSON/Excel (`.xlsx`), dan cetak laporan.
   - **Assign Role Admin / User**: Admin dapat memberikan akses Admin ke akun user lain melalui tombol **Jadikan Admin** (atau mencabutnya dengan **Jadikan User**) di tabel **Manajemen User & Daftar Karyawan**, serta memilih **Role Akun = Admin** saat mendaftarkan user baru. Akun Administrator bawaan (`admin`) tidak dapat diturunkan rolenya dan akun yang sedang login tidak dapat menurunkan dirinya sendiri.
2. **User (Attendance)**
   - Dibuat oleh Admin melalui tombol **Tambah User** (tab Input Absensi), form **Manajemen User & Daftar Karyawan** (tab Database Local), atau saat menambah NIK baru dengan opsi simpan ke daftar karyawan.
   - Password awal dibuat dari:
     - **Tanggal Lahir (`DDMMYYYY`)**, contoh `1994-05-12` → `12051994`, atau
     - **Input Manual Admin** (password bebas pilihan sendiri, minimal 6 karakter).
   - Admin dapat mereset password User kapan saja (dengan password manual atau tanggal lahir) dan menyalin kredensial dari popup **Kredensial Akun User**.
   - **Assign Role Admin / User**: di tabel **Manajemen User & Daftar Karyawan** (tab **Database Local**) setiap akun karyawan memiliki kolom **Role** dan tombol **Jadikan Admin** / **Jadikan User**. Saat mendaftarkan user baru (form Manajemen User atau modal **Tambah User**) ada pilihan **Role Akun** (User / Admin) sehingga user yang didaftarkan langsung mendapat role Admin bila dipilih.
   - Hak akses User dibatasi ketat:
     - Hanya melihat dan mengelola aktivitas absensi miliknya sendiri (**Posisi Attendance**, **Riwayat Aktivitas Saya**, **Absen Cepat**, dan **Input Absensi** terkunci ke NIK/nama akun sendiri).
     - Tidak bisa melihat aktivitas karyawan lain.
     - Tidak bisa mengakses tab **Data & Laporan**, **Database Local**, unduh CSV/JSON/Excel (`.xlsx`), backup/restore, maupun mencetak laporan (`Ctrl+P` dan print CSS diblokir).

Akun awal:
- **Admin**: `admin` / `admin123`
- **User**: tidak ada akun bawaan — akun user dibuat oleh Admin saat user ditambahkan.

> Database mulai **bersih tanpa data dummy**: daftar karyawan, akun user, dan rekaman absensi kosong dan bertambah dari input Admin/User. Setiap user baru otomatis terdaftar di daftar karyawan, akun login, dan daftar pengecekan lokasi GPS.

## Struktur Database Local

- **IndexedDB**: `AbsenLokalDB` (v2)
  - Object Store `attendance` (keyPath: `id`, index: `date`)
  - Object Store `employees` (keyPath: `id`)
  - Object Store `users` (keyPath: `id`)
- **localStorage** (mirror & pengaturan):
  - `absenlokal_attendance_v1`
  - `absenlokal_employees_v1`
  - `absenlokal_users_v1`
  - `absenlokal_settings_v1`
  - `absenlokal_theme_v1`
- **sessionStorage** (sesi login aktif):
  - `absenlokal_session_v1`
