
const KEY = "fynelle_data_v1";

const DEFAULT = {
  wallets: { SeaBank: 0, DANA: 0, Cash: 0 },
  categories: [
    "Jajan", "Tabungan", "Skincare", "Nongkrong",
    "Dana Darurat", "Kebutuhan", "Transportasi"
  ],
  allocations: {},
  transactions: [],
  savings: [],
  wishes: [],
  weeklyAllowance: 0,
  weeklyCarry: 0,
  weekKey: "",
  weekHistory: []
};

function loadData() {
  try {
    const old = JSON.parse(localStorage.getItem(KEY));
    if (!old) return structuredClone(DEFAULT);

    return {
      ...DEFAULT,
      ...old,
      wallets: { ...DEFAULT.wallets, ...(old.wallets || {}) },
      categories: old.categories || DEFAULT.categories,
      allocations: old.allocations || {},
      transactions: old.transactions || [],
      savings: old.savings || [],
      wishes: old.wishes || [],
      weekHistory: old.weekHistory || []
    };
  } catch {
    return structuredClone(DEFAULT);
  }
}

let data = loadData();

function money(n) {
  return "Rp" + Math.round(Number(n) || 0).toLocaleString("id-ID");
}

function num(value) {
  return Math.max(0, Math.round(Number(value) || 0));
}

function safe(value) {
  return String(value).replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  })[c]);
}

function save() {
  localStorage.setItem(KEY, JSON.stringify(data));
  renderAll();
}

function weekCode(date = new Date()) {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return d.getFullYear() + "-" +
    String(d.getMonth() + 1).padStart(2, "0") + "-" +
    String(d.getDate()).padStart(2, "0");
}

function currentWeekTransactions() {
  const start = weekCode();
  return data.transactions.filter(t =>
    t.type === "expense" &&
    t.category === "Jajan" &&
    (t.weekKey || weekCode(new Date(t.date))) === start
  );
}

function weeklySpent() {
  return currentWeekTransactions().reduce((s, t) => s + num(t.amount), 0);
}

function weeklyTotal() {
  return num(data.weeklyAllowance) + num(data.weeklyCarry);
}

function weeklyRemaining() {
  return Math.max(0, weeklyTotal() - weeklySpent());
}

// PERGANTIAN MINGGU OTOMATIS

function checkWeek() {
  const now = weekCode();

  if (!data.weekKey) {
    data.weekKey = now;
    return;
  }

  if (data.weekKey !== now) {
    const oldTotal = weeklyTotal();
    const oldSpent = weeklySpent();
    const remaining = Math.max(0, oldTotal - oldSpent);

    data.weekHistory.push({
      week: data.weekKey,
      total: oldTotal,
      spent: oldSpent,
      remaining
    });

    data.weeklyCarry = remaining;
    data.weeklyAllowance = 0;
    data.weekKey = now;

    localStorage.setItem(KEY, JSON.stringify(data));
  }
}

// NAVIGASI

function showPage(id) {
  document.querySelectorAll(".page").forEach(page => {
    page.classList.remove("active");
  });

  const selected = document.getElementById(id);
  if (!selected) return;

  selected.classList.add("active");
  renderAll();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

// PEMBAGIAN UANG

function renderCategories() {
  const list = document.getElementById("categoryList");

  list.innerHTML = data.categories.map((category, i) => `
    <div class="entry">
      <strong>${safe(category)}</strong>
      <input
        type="number"
        min="0"
        id="allocation-${i}"
        placeholder="Nominal Rp"
        value="${num(data.allocations[category]) || ""}"
        oninput="updateAllocationTotal()"
      >
      <div class="entry-actions">
        <button onclick="editCategory(${i})">Edit</button>
        <button class="danger" onclick="deleteCategory(${i})">Hapus</button>
      </div>
    </div>
  `).join("");

  const select = document.getElementById("transactionCategory");
  const previous = select.value;

  select.innerHTML = data.categories.map(c =>
    `<option value="${safe(c)}">${safe(c)}</option>`
  ).join("");

  if (data.categories.includes(previous)) select.value = previous;

  updateAllocationTotal();
}

function updateAllocationTotal() {
  let total = 0;

  data.categories.forEach((category, i) => {
    const input = document.getElementById("allocation-" + i);
    if (input) total += num(input.value);
  });

  const output = document.getElementById("allocationTotal");
  if (output) output.textContent = "Total pembagian: " + money(total);
}

function addCategory() {
  const name = prompt("Masukkan nama kategori:");

  if (!name || !name.trim()) return;

  if (data.categories.some(c =>
    c.toLowerCase() === name.trim().toLowerCase()
  )) {
    alert("Kategori sudah tersedia.");
    return;
  }

  data.categories.push(name.trim());
  save();
}

function editCategory(index) {
  const oldName = data.categories[index];
  const newName = prompt("Nama kategori baru:", oldName);

  if (!newName || !newName.trim()) return;

  const name = newName.trim();

  if (data.categories.some((c, i) =>
    i !== index && c.toLowerCase() === name.toLowerCase()
  )) {
    alert("Nama kategori sudah digunakan.");
    return;
  }

  data.categories[index] = name;

  if (data.allocations[oldName] !== undefined) {
    data.allocations[name] = data.allocations[oldName];
    delete data.allocations[oldName];
  }

  data.transactions.forEach(t => {
    if (t.category === oldName) t.category = name;
  });

  save();
}

function deleteCategory(index) {
  const name = data.categories[index];

  if (name === "Jajan") {
    alert("Kategori Jajan tidak bisa dihapus karena digunakan untuk menghitung uang jajan mingguan.");
    return;
  }

  if (!confirm("Hapus kategori " + name + "?")) return;

  data.categories.splice(index, 1);
  delete data.allocations[name];
  save();
}

function distributeMoney() {
  const amount = num(document.getElementById("budgetAmount").value);

  if (!amount) {
    alert("Masukkan nominal uang terlebih dahulu.");
    return;
  }

  const allocations = {};

  data.categories.forEach((category, i) => {
    allocations[category] = num(
      document.getElementById("allocation-" + i)?.value
    );
  });

  const total = Object.values(allocations).reduce((a, b) => a + b, 0);

  if (total > amount) {
    alert("Total pembagian melebihi nominal uang!");
    return;
  }

  if (!confirm(
    "Total uang: " + money(amount) +
    "\nTotal dibagikan: " + money(total) +
    "\nSimpan pembagian?"
  )) return;

  data.allocations = allocations;

  // Uang yang diterima ditambahkan ke dompet Cash.
  data.wallets.Cash += amount;

  // Jatah jajan baru ditambahkan ke sisa sebelumnya.
  data.weeklyAllowance += allocations.Jajan || 0;

  document.getElementById("budgetAmount").value = "";
  save();

  alert("Pembagian uang berhasil disimpan! ♡");
}

// TRANSAKSI

function addTransaction() {
  const type = document.getElementById("transactionType").value;
  const name = document.getElementById("transactionName").value.trim();
  const amount = num(document.getElementById("transactionAmount").value);
  const category = document.getElementById("transactionCategory").value;
  const wallet = document.getElementById("transactionWallet").value;

  if (!name || !amount) {
    alert("Nama dan nominal wajib diisi.");
    return;
  }

  if (type === "expense" && data.wallets[wallet] < amount) {
    alert("Saldo " + wallet + " tidak mencukupi!");
    return;
  }

  if (type === "expense" && category === "Jajan" &&
      weeklyRemaining() < amount) {
    alert("Uang jajan minggu ini tidak mencukupi!");
    return;
  }

  data.transactions.unshift({
    id: Date.now() + Math.random(),
    type,
    name,
    amount,
    category,
    wallet,
    date: new Date().toISOString(),
    weekKey: weekCode()
  });

  if (type === "income") {
    data.wallets[wallet] += amount;
  } else {
    data.wallets[wallet] -= amount;
  }

  document.getElementById("transactionName").value = "";
  document.getElementById("transactionAmount").value = "";

  save();
  alert("Transaksi berhasil dicatat! ♡");
}

function editTransaction(id) {
  const t = data.transactions.find(x => x.id === id);
  if (!t) return;

  const name = prompt("Nama transaksi:", t.name);
  if (name === null || !name.trim()) return;

  const amountInput = prompt("Nominal transaksi:", t.amount);
  if (amountInput === null) return;

  const amount = num(amountInput);
  if (!amount) {
    alert("Nominal tidak valid.");
    return;
  }

  const oldWallet = t.wallet;
  const oldAmount = t.amount;
  const oldType = t.type;

  // Kembalikan transaksi lama dahulu.
  if (oldType === "income") {
    data.wallets[oldWallet] -= oldAmount;
  } else {
    data.wallets[oldWallet] += oldAmount;
  }

  const wallet = prompt(
    "Pilih dompet: SeaBank, DANA, atau Cash",
    oldWallet
  );

  if (!wallet || !Object.hasOwn(data.wallets, wallet)) {
    // Batalkan perubahan saldo lama.
    if (oldType === "income") data.wallets[oldWallet] += oldAmount;
    else data.wallets[oldWallet] -= oldAmount;
    alert("Nama dompet tidak valid. Perubahan dibatalkan.");
    return;
  }

  if (oldType === "expense" && oldWallet === wallet) {
    if (data.wallets[wallet] < amount) {
      data.wallets[oldWallet] -= oldAmount;
      alert("Saldo tidak mencukupi.");
      return;
    }
  } else if (oldType === "expense" && data.wallets[wallet] < amount) {
    if (oldType === "income") data.wallets[oldWallet] += oldAmount;
    else data.wallets[oldWallet] -= oldAmount;
    alert("Saldo dompet baru tidak mencukupi.");
    return;
  }

  const category = prompt("Kategori:", t.category);
  if (!category || !data.categories.includes(category)) {
    if (oldType === "income") data.wallets[oldWallet] += oldAmount;
    else data.wallets[oldWallet] -= oldAmount;
    alert("Kategori tidak valid. Perubahan dibatalkan.");
    return;
  }

  t.name = name.trim();
  t.amount = amount;
  t.wallet = wallet;
  t.category = category;

  if (t.type === "income") data.wallets[wallet] += amount;
  else data.wallets[wallet] -= amount;

  save();
}

function deleteTransaction(id) {
  const index = data.transactions.findIndex(t => t.id === id);
  if (index < 0) return;

  const t = data.transactions[index];

  if (!confirm("Hapus transaksi " + t.name + "?")) return;

  if (t.type === "income") {
    data.wallets[t.wallet] -= t.amount;
  } else {
    data.wallets[t.wallet] += t.amount;
  }

  data.transactions.splice(index, 1);
  save();
}

function renderTransactions() {
  const filter = document.getElementById("transactionFilter").value;

  const list = data.transactions.filter(t =>
    filter === "all" || t.type === filter
  );

  const html = list.map(t => `
    <div class="entry">
      <strong>${safe(t.name)}</strong>
      <p>${safe(t.category)} · ${safe(t.wallet)}</p>
      <div class="amount" style="color:${t.type === "income" ? "#579879" : "#c87596"}">
        ${t.type === "income" ? "+" : "-"}${money(t.amount)}
      </div>
      <small>${new Date(t.date).toLocaleDateString("id-ID")}</small>
      <div class="entry-actions">
        <button onclick="editTransaction(${t.id})">Edit</button>
        <button class="danger" onclick="deleteTransaction(${t.id})">Hapus</button>
      </div>
    </div>
  `).join("");

  document.getElementById("transactionList").innerHTML =
    html || "<p>Belum ada transaksi ♡</p>";

  document.getElementById("recentTransactions").innerHTML =
    data.transactions.slice(0, 3).map(t => `
      <div class="entry">
        <strong>${safe(t.name)}</strong>
        <span>${safe(t.category)}</span>
        <div class="amount">${t.type === "income" ? "+" : "-"}${money(t.amount)}</div>
      </div>
    `).join("") || "<p>Belum ada transaksi ♡</p>";
}

// TABUNGAN

function addSaving() {
  const name = document.getElementById("savingName").value.trim();
  const target = num(document.getElementById("savingTarget").value);
  const amount = num(document.getElementById("savingAmount").value);

  if (!name || !target) {
    alert("Isi nama dan target tabungan.");
    return;
  }

  data.savings.push({
    id: Date.now(),
    name,
    target,
    amount
  });

  document.getElementById("savingName").value = "";
  document.getElementById("savingTarget").value = "";
  document.getElementById("savingAmount").value = "";

  save();
}

function editSaving(id) {
  const s = data.savings.find(x => x.id === id);
  if (!s) return;

  const name = prompt("Nama tabungan:", s.name);
  if (name === null || !name.trim()) return;

  const target = prompt("Target:", s.target);
  if (target === null || !num(target)) return;

  const amount = prompt("Nominal terkumpul:", s.amount);
  if (amount === null) return;

  s.name = name.trim();
  s.target = num(target);
  s.amount = num(amount);
  save();
}

function deleteSaving(id) {
  if (!confirm("Hapus target tabungan?")) return;
  data.savings = data.savings.filter(s => s.id !== id);
  save();
}

function renderSavings() {
  document.getElementById("savingList").innerHTML =
    data.savings.map(s => {
      const percent = Math.min(100, s.amount / s.target * 100);
      return `
        <div class="entry">
          <strong>${safe(s.name)}</strong>
          <p>Terkumpul: ${money(s.amount)}</p>
          <p>Target: ${money(s.target)}</p>
          <div class="progress">
            <div style="width:${percent}%"></div>
          </div>
          <p>${percent.toFixed(1)}% tercapai</p>
          <div class="entry-actions">
            <button onclick="editSaving(${s.id})">Edit</button>
            <button class="danger" onclick="deleteSaving(${s.id})">Hapus</button>
          </div>
        </div>
      `;
    }).join("") || "<p>Belum ada tabungan ♡</p>";
}

// DOMPET

function renderWallets() {
  document.getElementById("walletSummary").innerHTML =
    Object.entries(data.wallets).map(([name, amount]) => `
      <div class="wallet-item">
        ${safe(name)}
        <strong>${money(amount)}</strong>
      </div>
    `).join("");

  document.getElementById("walletList").innerHTML =
    Object.entries(data.wallets).map(([name, amount]) => `
      <div class="entry">
        <strong>${safe(name)}</strong>
        <div class="amount">${money(amount)}</div>
        <button class="secondary" onclick="editWallet('${name}')">Ubah Saldo</button>
      </div>
    `).join("");
}

function editWallet(name) {
  const value = prompt("Saldo terbaru " + name + ":", data.wallets[name]);
  if (value === null || value.trim() === "") return;

  data.wallets[name] = num(value);
  save();
}

// WISHLIST

function addWish() {
  const name = document.getElementById("wishName").value.trim();
  const price = num(document.getElementById("wishPrice").value);

  if (!name || !price) {
    alert("Isi nama dan harga wishlist.");
    return;
  }

  data.wishes.push({ id: Date.now(), name, price, done: false });

  document.getElementById("wishName").value = "";
  document.getElementById("wishPrice").value = "";

  save();
}

function toggleWish(id) {
  const w = data.wishes.find(x => x.id === id);
  if (!w) return;
  w.done = !w.done;
  save();
}

function deleteWish(id) {
  if (!confirm("Hapus wishlist ini?")) return;
  data.wishes = data.wishes.filter(w => w.id !== id);
  save();
}

function renderWishes() {
  document.getElementById("wishList").innerHTML =
    data.wishes.map(w => `
      <div class="entry">
        <strong>${safe(w.name)}</strong>
        <p>${money(w.price)}</p>
        <p>${w.done ? "♡ Sudah tercapai" : "Belum tercapai"}</p>
        <div class="entry-actions">
          <button onclick="toggleWish(${w.id})">Ubah Status</button>
          <button class="danger" onclick="deleteWish(${w.id})">Hapus</button>
        </div>
      </div>
    `).join("") || "<p>Wishlist masih kosong ♡</p>";
}

// BERANDA

function renderHome() {
  const total = Object.values(data.wallets).reduce((a, b) => a + num(b), 0);

  const income = data.transactions
    .filter(t => t.type === "income")
    .reduce((a, t) => a + num(t.amount), 0);

  const expense = data.transactions
    .filter(t => t.type === "expense")
    .reduce((a, t) => a + num(t.amount), 0);

  document.getElementById("totalBalance").textContent = money(total);
  document.getElementById("income").textContent = money(income);
  document.getElementById("expense").textContent = money(expense);

  document.getElementById("weeklyTotal").textContent = money(weeklyTotal());
  document.getElementById("weeklySpent").textContent = money(weeklySpent());
  document.getElementById("weeklyRemaining").textContent = money(weeklyRemaining());

  const percent = weeklyTotal()
    ? Math.min(100, weeklySpent() / weeklyTotal() * 100)
    : 0;

  document.getElementById("weeklyProgress").style.width = percent + "%";

  document.getElementById("weeklyCarryInfo").textContent =
    data.weeklyCarry > 0
      ? "Termasuk sisa minggu sebelumnya: " + money(data.weeklyCarry)
      : "Semangat mengatur uang minggu ini ♡";

  document.getElementById("today").textContent =
    new Date().toLocaleDateString("id-ID", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
}

// BACKUP DAN RESTORE

function exportData() {
  const blob = new Blob(
    [JSON.stringify(data, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "Fynelle-Backup.json";
  a.click();
  URL.revokeObjectURL(url);
}

function importData(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();

  reader.onload = () => {
    try {
      const imported = JSON.parse(reader.result);

      if (!imported.wallets || !Array.isArray(imported.transactions)) {
        throw new Error("Format backup tidak sesuai.");
      }

      if (!confirm("Pulihkan data dari file backup? Data sekarang akan diganti.")) return;

      data = {
        ...DEFAULT,
        ...imported,
        wallets: { ...DEFAULT.wallets, ...imported.wallets }
      };

      save();
      alert("Data berhasil dipulihkan!");
    } catch (error) {
      alert("File backup tidak valid.");
    }

    event.target.value = "";
  };

  reader.readAsText(file);
}

function resetData() {
  if (!confirm("Yakin menghapus semua data Fynelle? Unduh backup dahulu jika masih diperlukan.")) return;

  data = structuredClone(DEFAULT);
  data.weekKey = weekCode();
  save();
  alert("Semua data sudah direset.");
}

// TAMPILKAN SEMUA

function renderAll() {
  renderHome();
  renderCategories();
  renderTransactions();
  renderSavings();
  renderWallets();
  renderWishes();
}

checkWeek();
renderAll();
