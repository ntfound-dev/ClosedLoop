# ClosedLoop
Aplikasi lokal untuk satu moderator dan satu grup Telegram. Setiap permintaan punya pemilik. Peminta memberi persetujuan terakhir lewat tombol Telegram.

## Jalankan di Termux atau komputer
Gunakan Node.js 24 dengan modul bawaan node:sqlite. Ekstrak ZIP, masuk ke folder ClosedLoop, lalu jalankan `npm start`. Buka http://127.0.0.1:4173 pada perangkat yang sama. SDK Even Hub 0.0.16 sudah disertakan dengan lisensinya, sehingga aplikasi tidak memerlukan npm install.

## Coba alurnya
Tekan **Permintaan latihan**, pilih **Ambil permintaan**, lalu **Tandai selesai**. Periksa status **Menunggu konfirmasi**. Tekan **Peran peminta · Sudah beres** dan lihat waktu konfirmasi. Muat ulang halaman untuk melihat riwayat tersimpan. Data latihan dan grup asli menggunakan basis data terpisah.

## Hubungkan satu grup Telegram
1. Dengan persetujuan admin, buat bot uji melalui @BotFather dan tambahkan ke grup uji. Aktifkan privacy mode. Bot perlu bisa membaca perintah dan mengirim balasan. Jangan jalankan webhook atau polling lain dengan token yang sama.
2. Salin `.env.example` menjadi `.env`. Isi token, ID numerik grup, ID Telegram moderator, dan nama yang ditampilkan. Untuk menemukan ID dengan bot uji baru, kirim perintah yang ditujukan ke bot di grup saat server berhenti. Jalankan potongan di bawah di Termux setelah mengisi token dalam .env. ID anggota yang mengirim perintah muncul sebagai pengirim.
3. Jalankan ulang `npm start`. Pastikan panel menerima status koneksi. Dashboard memberikan kendali kepada pengguna perangkat lokal sebagai moderator terkonfigurasi. Jalankan hanya pada perangkat moderator, dengan satu proses per token.
4. Dari akun peminta, kirim `/minta@NamaBot Link pendaftaran rusak, bisa dibantu?`. Bot mencatat kartu dan membalas pesan asli. Moderator juga bisa membalas pesan anggota dengan `/tandai@NamaBot`. Pertanyaan anggota yang langsung membalas bot dan berakhir dengan tanda tanya juga masuk.
5. Moderator mengambil kartu, memperbaiki link di grup, lalu menekan **Tandai selesai**. Periksa balasan Telegram. Hanya akun peminta asli dapat memakai tombol **Sudah beres** untuk menutup kartu. Jika pesan gagal terkirim, panel menampilkan kesalahan dan backend mencoba lagi. Pengiriman ulang setelah koneksi putus dapat menggandakan balasan Telegram. Transisi status tetap satu kali.

```sh
node --env-file=.env --input-type=module <<'JS'
const url = 'https://api.telegram.org/bot' + process.env.TELEGRAM_BOT_TOKEN + '/getUpdates';
const data = await (await fetch(url)).json();
for (const {message:m} of data.result || []) {
  if (m) console.log({grup:m.chat.id, pengirim:m.from?.id});
}
JS
```

## Even Hub G2
Di komputer desktop dengan server yang berjalan pada mesin yang sama, buka terminal kedua:
```sh
npx --yes @evenrealities/evenhub-simulator@0.9.5 http://127.0.0.1:4173
```
Saat bridge siap, panel menampilkan **G2 terhubung**. Satu kartu memperlihatkan peminta, ringkasan, status dan aksi. Ketuk sekali untuk mengambil, lalu ketuk setelah pekerjaan selesai. Geser untuk berpindah kartu. Konfirmasi akhir tetap dilakukan oleh peminta. Browser biasa menyediakan pratinjau. Distribusi ke perangkat fisik belum diuji.

## Data dan uji
SQLite menyimpan maksimal 500 karakter per permintaan, ID sumber dan peminta, status, serta waktu tiap tahap. Tautan tersedia untuk supergrup atau grup dengan username. Untuk menghapus seluruh arsip lokal grup, hentikan server, lalu hapus file SQLite grup yang sesuai di folder data beserta berkas -wal dan -shm jika ada. Pesan yang sudah dikirim tetap dikelola di Telegram.
Jalankan `npm test` untuk memeriksa hak peminta, penugasan ganda dan penandaan manual. Untuk uji komunitas, ukur waktu sampai permintaan diambil dan minta dua moderator mencoba alur yang sama.

## Deployment Vercel
Build menghasilkan demo interaktif di dist. Data simulasi milik browser pengguna. Backend lokal menyediakan integrasi eksternal dengan kredensial operator.
