const DEFAULT_TOKEN = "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";
const GITHUB_FILE_PATH = "data.json";

let masterSiswa = {};
let appData = {
    kas: {},
    tabungan: {},
    historyKas: [],
    historyTabungan: []
};

document.addEventListener("DOMContentLoaded", () => {
    initSiswaData();
    loadGithubSettings();
    loadLocalData();
    renderAll();
});

// --- BACA SISWA DARI OPTION HTML ---
function initSiswaData() {
    const kasSelect = document.getElementById("absenKas");
    const tabunganSelect = document.getElementById("absenTabungan");

    tabunganSelect.innerHTML = kasSelect.innerHTML;

    Array.from(kasSelect.options).forEach(opt => {
        if (opt.value) {
            masterSiswa[opt.value] = opt.text.replace(/^\d+\.\s*/, '');
        }
    });
}

// --- FUNGSI DOWNLOAD PDF ---
function downloadPDF() {
    const pdfArea = document.getElementById("printArea");
    const pdfTableBody = document.getElementById("pdfTableBody");
    const pdfDate = document.getElementById("pdfDate");

    const now = new Date();
    pdfDate.innerText = `Dicetak Pada: ${now.toLocaleDateString('id-ID', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}`;

    let totalKas = 0;
    let totalTabungan = 0;
    pdfTableBody.innerHTML = "";

    Object.keys(masterSiswa).sort((a,b) => a - b).forEach(absen => {
        const saldoKas = appData.kas[absen] ? appData.kas[absen].saldo : 0;
        const saldoTabungan = appData.tabungan[absen] ? appData.tabungan[absen].saldo : 0;

        totalKas += saldoKas;
        totalTabungan += saldoTabungan;

        pdfTableBody.innerHTML += `
            <tr>
                <td style="text-align: center;">${absen}</td>
                <td>${masterSiswa[absen]}</td>
                <td>Rp ${saldoKas.toLocaleString('id-ID')}</td>
                <td>Rp ${saldoTabungan.toLocaleString('id-ID')}</td>
            </tr>
        `;
    });

    document.getElementById("pdfTotalKas").innerText = `Rp ${totalKas.toLocaleString('id-ID')}`;
    document.getElementById("pdfTotalTabungan").innerText = `Rp ${totalTabungan.toLocaleString('id-ID')}`;

    pdfArea.style.display = "block";

    const opt = {
        margin:       [10, 10, 10, 10],
        filename:     `Rekap_Kas_Tabungan_XRPL3_${now.toISOString().slice(0,10)}.pdf`,
        image:        { type: 'jpeg', quality: 0.98 },
        html2canvas:  { scale: 2 },
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' }
    };

    html2pdf().set(opt).from(pdfArea).save().then(() => {
        pdfArea.style.display = "none";
    });
}

// --- MODAL CONTROLLER ---
function openSettingsModal() {
    document.getElementById("settingsModal").style.display = "flex";
}

function closeSettingsModal() {
    document.getElementById("settingsModal").style.display = "none";
}

// --- GITHUB & STORAGE ---
function loadGithubSettings() {
    const savedToken = localStorage.getItem("gh_token") || DEFAULT_TOKEN;
    const savedRepo = localStorage.getItem("gh_repo") || "";

    document.getElementById("ghToken").value = savedToken;
    document.getElementById("ghRepo").value = savedRepo;

    if (!localStorage.getItem("gh_token")) {
        localStorage.setItem("gh_token", DEFAULT_TOKEN);
    }
}

function saveGithubSettings() {
    const token = document.getElementById("ghToken").value.trim();
    const repo = document.getElementById("ghRepo").value.trim();

    localStorage.setItem("gh_token", token);
    localStorage.setItem("gh_repo", repo);

    alert("Pengaturan GitHub Berhasil Disimpan!");
    closeSettingsModal();
    syncToGithub();
}

function loadLocalData() {
    const data = localStorage.getItem("xrpl3_data");
    if (data) {
        appData = JSON.parse(data);
    }
}

function saveData() {
    localStorage.setItem("xrpl3_data", JSON.stringify(appData));
    renderAll();
    syncToGithub();
}

async function syncToGithub() {
    const token = localStorage.getItem("gh_token") || DEFAULT_TOKEN;
    const repo = localStorage.getItem("gh_repo");
    const badge = document.getElementById("syncBadge");

    if (!repo) {
        badge.className = "dot-status";
        return;
    }

    try {
        const url = `https://api.github.com/repos/${repo}/contents/${GITHUB_FILE_PATH}`;
        
        let sha = "";
        const getRes = await fetch(url, {
            headers: { Authorization: `token ${token}` }
        });
        
        if (getRes.ok) {
            const getData = await getRes.json();
            sha = getData.sha;
        }

        const contentEncoded = btoa(unescape(encodeURIComponent(JSON.stringify(appData, null, 2))));
        
        const putRes = await fetch(url, {
            method: "PUT",
            headers: {
                Authorization: `token ${token}`,
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                message: "auto-sync: update data kas & tabungan",
                content: contentEncoded,
                sha: sha ? sha : undefined
            })
        });

        if (putRes.ok) {
            badge.className = "dot-status active";
        } else {
            badge.className = "dot-status error";
        }
    } catch (err) {
        console.error("GitHub Sync Error:", err);
        badge.className = "dot-status error";
    }
}

// --- TAB SYSTEM ---
function switchTab(tab) {
    document.querySelectorAll(".tab-content").forEach(el => el.classList.remove("active"));
    document.querySelectorAll(".tab-btn").forEach(el => el.className = "tab-btn");

    if (tab === 'kas') {
        document.getElementById("tab-kas").classList.add("active");
        document.getElementById("btnTabKas").classList.add("active-kas");
    } else {
        document.getElementById("tab-tabungan").classList.add("active");
        document.getElementById("btnTabTabungan").classList.add("active-tabungan");
    }
}

// --- TRANSAKSI ---
function handleTransaction(event, category) {
    event.preventDefault();
    const isKas = category === 'kas';
    
    const absen = document.getElementById(isKas ? 'absenKas' : 'absenTabungan').value;
    const nama = masterSiswa[absen];
    const tipe = document.getElementById(isKas ? 'tipeKas' : 'tipeTabungan').value;
    const jumlah = parseInt(document.getElementById(isKas ? 'jumlahKas' : 'jumlahTabungan').value);

    if (!absen) return;

    const store = isKas ? appData.kas : appData.tabungan;
    const history = isKas ? appData.historyKas : appData.historyTabungan;

    if (!store[absen]) {
        store[absen] = { nama: nama, saldo: 0 };
    }
    
    store[absen].nama = nama;

    if (tipe === 'tambah') {
        store[absen].saldo += jumlah;
    } else {
        store[absen].saldo -= jumlah;
    }

    history.unshift({
        id: Date.now(),
        date: new Date().toLocaleDateString('id-ID'),
        absen: absen,
        nama: nama,
        type: tipe,
        amount: jumlah
    });

    saveData();
    event.target.reset();
}

function handleGlobalExpense(event) {
    event.preventDefault();
    const ket = document.getElementById("keteranganGuru").value.trim();
    const totalPengeluaran = parseInt(document.getElementById("totalPengeluaranGuru").value);

    const daftarAbsen = Object.keys(masterSiswa);
    let potonganPerOrang = Math.ceil((totalPengeluaran / daftarAbsen.length) / 1000) * 1000;

    if (confirm(`Total Rp ${totalPengeluaran.toLocaleString()} akan dipotong Rp ${potonganPerOrang.toLocaleString()} dari masing-masing ${daftarAbsen.length} siswa. Lanjutkan?`)) {
        
        daftarAbsen.forEach(absen => {
            if (!appData.kas[absen]) {
                appData.kas[absen] = { nama: masterSiswa[absen], saldo: 0 };
            }
            appData.kas[absen].saldo -= potonganPerOrang;
        });

        appData.historyKas.unshift({
            id: Date.now(),
            date: new Date().toLocaleDateString('id-ID'),
            absen: 'ALL',
            nama: `[PENGELUARAN] ${ket}`,
            type: 'kurang',
            amount: potonganPerOrang
        });

        saveData();
        event.target.reset();
    }
}

function deleteStudent(absen, category) {
    if (confirm(`Reset saldo ${category.toUpperCase()} siswa absen ${absen}?`)) {
        delete appData[category][absen];
        saveData();
    }
}

// --- RENDER UI ---
function renderAll() {
    let totalKas = 0;
    const listKasEl = document.getElementById("listKas");
    listKasEl.innerHTML = "";
    
    Object.keys(masterSiswa).sort((a,b) => a - b).forEach(absen => {
        const item = appData.kas[absen] || { saldo: 0 };
        totalKas += item.saldo;
        listKasEl.innerHTML += `
            <tr>
                <td>${absen}</td>
                <td>${masterSiswa[absen]}</td>
                <td><b>Rp ${item.saldo.toLocaleString('id-ID')}</b></td>
                <td style="text-align: center;"><button onclick="deleteStudent('${absen}', 'kas')" class="btn-del">Reset</button></td>
            </tr>
        `;
    });
    document.getElementById("totalKas").innerText = `Rp ${totalKas.toLocaleString('id-ID')}`;

    let totalTabungan = 0;
    const listTabunganEl = document.getElementById("listTabungan");
    listTabunganEl.innerHTML = "";

    Object.keys(masterSiswa).sort((a,b) => a - b).forEach(absen => {
        const item = appData.tabungan[absen] || { saldo: 0 };
        totalTabungan += item.saldo;
        listTabunganEl.innerHTML += `
            <tr>
                <td>${absen}</td>
                <td>${masterSiswa[absen]}</td>
                <td><b>Rp ${item.saldo.toLocaleString('id-ID')}</b></td>
                <td style="text-align: center;"><button onclick="deleteStudent('${absen}', 'tabungan')" class="btn-del">Reset</button></td>
            </tr>
        `;
    });
    document.getElementById("totalTabungan").innerText = `Rp ${totalTabungan.toLocaleString('id-ID')}`;

    renderHistory("historyKas", appData.historyKas);
    renderHistory("historyTabungan", appData.historyTabungan);
}

function renderHistory(elementId, historyData) {
    const el = document.getElementById(elementId);
    el.innerHTML = "";
    historyData.slice(0, 15).forEach(h => {
        const isPlus = h.type === 'tambah';
        el.innerHTML += `
            <tr>
                <td>${h.date}</td>
                <td>${h.absen}</td>
                <td>${h.nama}</td>
                <td style="color:${isPlus ? '#10b981' : '#ef4444'}">${isPlus ? 'Masuk (+)' : 'Keluar (-)'}</td>
                <td>Rp ${h.amount.toLocaleString('id-ID')}</td>
            </tr>
        `;
    });
}

// --- EXPORT & IMPORT JSON ---
function exportData() {
    const blob = new Blob([JSON.stringify(appData, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `xrpl3_rekap_${new Date().toISOString().slice(0,10)}.json`;
    a.click();
}

function triggerImport() { document.getElementById("importFile").click(); }

function importData(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
        try {
            appData = JSON.parse(e.target.result);
            saveData();
            alert("Data berhasil diimport!");
            closeSettingsModal();
        } catch (err) {
            alert("File JSON tidak valid!");
        }
    };
    reader.readAsText(file);
}
