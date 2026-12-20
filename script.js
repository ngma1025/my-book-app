// --- 設定 ---
const GAS_ENDPOINT = "https://script.google.com/macros/s/AKfycbzCa65ldqllmQS2Yxq1VbaU2ygtdQHLT7KhsvgJbyKWLP6LSpqZO_ahPVXltb2PkwS8vg/exec";
const STORAGE_KEY = "book_pro_cache_v2_0";
let allBooks = [];
let currentNewReleases = [];
let currentBacklist = [];
let loadedNew = false;
let loadedBacklist = false;

/* =====================================================================
 * 既存機能：初期化・絞り込み・一覧描画・編集・削除・スキャン
 * ===================================================================== */

async function init() {
  const statusEl = document.getElementById('sync-status');
  const cache = localStorage.getItem(STORAGE_KEY);
  allBooks = cache ? JSON.parse(cache) : [];
  
  applyFilters(); 
  
  try {
    const res = await fetch(GAS_ENDPOINT);
    const data = await res.json();
    if (Array.isArray(data)) {
      allBooks = data.slice(1); 
      localStorage.setItem(STORAGE_KEY, JSON.stringify(allBooks));
      applyFilters();
      statusEl.innerText = "ONLINE ✅";
      statusEl.classList.add("online");
    }
  } catch (e) { 
    statusEl.innerText = "OFFLINE ⚠️";
    statusEl.classList.remove("online");
  }
}

function applyFilters() {
  const genreVal = document.getElementById('filter-genre').value;
  const userVal = document.getElementById('filter-user').value;
  const statusVal = document.getElementById('filter-status').value; 

  const filtered = allBooks.filter(b => {
    const matchGenre = (genreVal === "All") || (b[4] === genreVal); 
    const matchUser = (userVal === "All") || (b[7] === userVal);    
    const matchStatus = (statusVal === "All") || (b[8] === statusVal); 
    return matchGenre && matchUser && matchStatus;
  });

  renderBooks(filtered);
}

function renderBooks(booksToRender) {
  const list = document.getElementById("book-list");
  if (!list) return;

  if (booksToRender.length === 0) {
    list.innerHTML = `<div style="grid-column: 1/-1; text-align: center; padding: 30px; color: #64748b;">該当する本がありません</div>`;
    return;
  }

  list.innerHTML = [...booksToRender].reverse().map(b => {
    const g = b[4] || 'その他';
    const u = b[7] || 'All';
    const s = b[8] || '未設定'; 
    
    return `
      <div class="book-card">
        <div class="badge-container">
          <span class="genre-badge badge-${g}">${g}</span>
          <span class="user-badge badge-${u}">${u}</span>
          <span class="status-badge badge-${s}">${s}</span>
        </div>
        <div style="font-weight:bold; color:#1e293b; font-size:0.95rem;">${escapeHtml(b[0])}</div>
        <div style="font-size:0.8rem; color:#64748b; margin-top:2px;">${escapeHtml(b[1])}</div>
        <div style="font-size:0.75rem; color:#94a3b8; margin-top:1px;">${escapeHtml(b[2] || '')}</div>
        
        <div class="card-actions">
          <a href="https://calil.jp/book/${b[6]}" target="_blank" class="card-btn btn-blue">🔍 検索</a>
          <div onclick="openEdit('${b[6]}','${escapeAttr(b[0])}','${g}','${u}','${s}')" class="card-btn btn-green">🔧 編集</div>
          <div onclick="deleteLocal('${b[6]}','${escapeAttr(b[0])}')" class="card-btn btn-red">🗑️ 削除</div>
        </div>
      </div>`;
  }).join('');
}

function openEdit(isbn, title, g, u, s) {
  const preview = document.getElementById("preview");
  preview.style.display = "block";
  preview.scrollIntoView({ behavior: 'smooth' });

  document.getElementById("pre-title").innerText = "編集: " + title;
  document.getElementById("pre-author").innerText = "ISBN: " + isbn;
  document.getElementById("edit-genre").value = g;
  document.getElementById("edit-user").value = u;
  
  const statusEl = document.getElementById("edit-status");
  if (Array.from(statusEl.options).some(opt => opt.value === s)) {
    statusEl.value = s;
  }

  document.getElementById("btn-save").onclick = () => updateProcess(isbn);
}

async function updateProcess(isbn) {
  const data = {
    action: "update",
    isbn: isbn,
    genre: document.getElementById("edit-genre").value,
    userName: document.getElementById("edit-user").value,
    status: document.getElementById("edit-status").value 
  };
  document.getElementById("preview").style.display = "none";
  document.getElementById('sync-status').innerText = "UPDATING...";
  await fetch(GAS_ENDPOINT, { method: "POST", mode: "no-cors", body: JSON.stringify(data) });
  setTimeout(init, 2000);
}

async function fetchInfo(isbn) {
  const isDuplicate = allBooks.some(b => b[6] && b[6].toString() === isbn.toString());
  if (isDuplicate) {
    alert("この書籍はすでに登録されています（ISBN: " + isbn + "）");
    return;
  }

  const res = await fetch(`https://api.openbd.jp/v1/get?isbn=${isbn}`);
  const data = await res.json();
  if (data && data[0]) {
    const s = data[0].summary;
    document.getElementById("preview").style.display = "block";
    document.getElementById("pre-title").innerText = s.title;
    document.getElementById("pre-author").innerText = s.author;
    document.getElementById("pre-publisher").innerText = s.publisher || "";
    document.getElementById("btn-save").onclick = () => saveProcess({ 
      ...s, isbn, 
      genre: document.getElementById("edit-genre").value,
      userName: document.getElementById("edit-user").value,
      status: document.getElementById("edit-status").value 
    });
  } else {
    alert("書籍情報が見つかりませんでした。");
  }
}

async function saveProcess(book) {
  document.getElementById("preview").style.display = "none";
  await fetch(GAS_ENDPOINT, { method: "POST", mode: "no-cors", body: JSON.stringify(book) });
  setTimeout(init, 2000);
}

async function deleteLocal(isbn, title) {
  if (!confirm(title + " を削除しますか？")) return;
  fetch(GAS_ENDPOINT, { method: "POST", mode: "no-cors", body: JSON.stringify({ action: "delete", isbn }) });
  setTimeout(init, 2000);
}

function manualRegister() {
  const val = document.getElementById('manual-isbn').value.replace(/\D/g, "");
  if (val.length === 13) fetchInfo(val);
  else alert("ISBNを入力してください。");
}

const scanBtn = document.getElementById('scan-toggle');
let html5QrCode = new Html5Qrcode("reader");
let isScanning = false;
scanBtn.onclick = async () => {
  if (!isScanning) {
    document.getElementById('reader').style.display = 'block';
    scanBtn.innerText = "⏹️ 停止";
    await html5QrCode.start({ facingMode: "environment" }, { fps: 10, qrbox: 250 }, (txt) => {
      const c = txt.replace(/\D/g, "");
      if (c.length === 13) {
        html5QrCode.stop();
        isScanning = false;
        document.getElementById('reader').style.display = 'none';
        scanBtn.innerText = "📷 開始";
        fetchInfo(c);
      }
    });
    isScanning = true;
  } else {
    await html5QrCode.stop();
    isScanning = false;
    document.getElementById('reader').style.display = 'none';
    scanBtn.innerText = "📷 開始";
  }
};

/* =====================================================================
 * 追加機能：タブ切り替え・新刊おすすめ・既刊ランダム5選・予約待ち追加
 * ===================================================================== */

function switchTab(target) {
  const tabs = ['library', 'new', 'backlist'];
  tabs.forEach(t => {
    const panel = document.getElementById(`tab-${t}`);
    const btn = document.getElementById(`btn-tab-${t}`);
    if (panel) panel.style.display = (t === target) ? 'block' : 'none';
    if (btn) btn.classList.toggle('active', t === target);
  });

  if (target === 'new' && !loadedNew) {
    loadRecommendations('new');
  }
  if (target === 'backlist' && !loadedBacklist) {
    loadRecommendations('backlist');
  }
}

async function loadRecommendations(type) {
  const statusEl = document.getElementById(type === 'new' ? 'new-status' : 'backlist-status');
  statusEl.innerText = "読み込み中...";
  try {
    const res = await fetch(`${GAS_ENDPOINT}?type=${type}`);
    const books = await res.json();
    if (Array.isArray(books)) {
      if (type === 'new') {
        loadedNew = true;
        currentNewReleases = books;
        renderRecCards(books, 'new-cards', 'new');
      } else {
        loadedBacklist = true;
        currentBacklist = books;
        renderRecCards(books, 'backlist-cards', 'backlist');
      }
      statusEl.innerText = books.length ? `最終更新: ${books[0].updatedAt || ''}` : '';
    } else {
      statusEl.innerText = books.error ? `エラー: ${books.error}` : '';
    }
  } catch (e) {
    statusEl.innerText = "読み込みに失敗しました（OFFLINE）";
  }
}

async function handleRefreshNewReleases() {
  const btn = document.getElementById('new-shuffle-btn');
  const statusEl = document.getElementById('new-status');
  const excludeTitles = currentNewReleases.map(b => b.title);

  btn.disabled = true;
  btn.innerText = "⏳ 更新中...";
  statusEl.innerText = "新刊候補を取得して5冊を厳選しています...";

  try {
    const res = await fetch(GAS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "refreshNew", excludeTitles })
    });
    const data = await res.json();
    if (data.status === "ok" && Array.isArray(data.books)) {
      loadedNew = true;
      currentNewReleases = data.books;
      renderRecCards(data.books, 'new-cards', 'new');
      statusEl.innerText = data.books.length ? `更新完了（${data.books[0].updatedAt || ''}）` : "新刊が見つかりませんでした。もう一度お試しください。";
    } else {
      statusEl.innerText = "エラー: " + (data.error || "更新に失敗しました。");
    }
  } catch (e) {
    statusEl.innerText = "通信エラー: " + e.message;
  } finally {
    btn.disabled = false;
    btn.innerText = "🔄 別の5冊を見る";
  }
}

async function handleRefreshBacklist() {
  const btn = document.getElementById('backlist-shuffle-btn');
  const statusEl = document.getElementById('backlist-status');
  const excludeTitles = currentBacklist.map(b => b.title);

  btn.disabled = true;
  btn.innerText = "⏳ 生成中...";
  statusEl.innerText = "あなたの蔵書をもとに新しい5冊を選んでいます...";

  try {
    const res = await fetch(GAS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "refreshBacklist", excludeTitles })
    });
    const data = await res.json();
    if (data.status === "ok" && Array.isArray(data.books)) {
      loadedBacklist = true;
      currentBacklist = data.books;
      renderRecCards(data.books, 'backlist-cards', 'backlist');
      statusEl.innerText = data.books.length ? `更新完了（${data.books[0].updatedAt || ''}）` : "おすすめが見つかりませんでした。もう一度お試しください。";
    } else {
      statusEl.innerText = "エラー: " + (data.error || "生成に失敗しました。");
    }
  } catch (e) {
    statusEl.innerText = "通信エラー: " + e.message;
  } finally {
    btn.disabled = false;
    btn.innerText = "🔄 別の5冊を見る";
  }
}

function renderRecCards(books, containerId, type) {
  const container = document.getElementById(containerId);
  if (!container) return;

  if (!books || books.length === 0) {
    container.innerHTML = `<p style="color:#64748b; font-size:0.9rem;">まだおすすめがありません。「🔄 別の5冊を見る」を押してください。</p>`;
    return;
  }

  container.innerHTML = '';
  books.forEach(book => {
    const card = document.createElement('div');
    card.className = 'rec-card';

    const badgeClass = (type === 'new') ? 'new' : 'backlist';
    const dateLabel = (type === 'new') ? `発売: ${book.releaseDate}` : book.releaseDate;

    card.innerHTML = `
      <div class="rec-meta">
        <span class="rec-badge ${badgeClass}">${escapeHtml(book.genre || 'その他')}</span>
        ${book.releaseDate ? `<span>${escapeHtml(String(dateLabel))}</span>` : ''}
      </div>
      <div class="rec-title">${escapeHtml(book.title)}</div>
      <div class="rec-author">${escapeHtml(book.author)} / ${escapeHtml(book.publisher)}</div>
      <p class="rec-reason">${escapeHtml(book.reason)}</p>
    `;

    const addBtn = document.createElement('button');
    addBtn.className = 'rec-add-btn';
    addBtn.innerText = '＋ 予約待ちで追加';
    addBtn.onclick = () => addRecommendedToWishlist(book, addBtn);
    card.appendChild(addBtn);

    container.appendChild(card);
  });
}

async function addRecommendedToWishlist(book, btnEl) {
  if (btnEl) {
    btnEl.disabled = true;
    btnEl.innerText = '⏳ 追加中...';
  }

  const userFilterEl = document.getElementById('filter-user');
  const userName = (userFilterEl && userFilterEl.value !== 'All') ? userFilterEl.value : 'Dai';

  try {
    const res = await fetch(GAS_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "addRecommended", book, userName })
    });
    const data = await res.json();

    if (data.status === 'added') {
      btnEl.innerText = '✓ 追加済み（予約待ち）';
      btnEl.classList.add('added');
      // 一覧キャッシュもバックグラウンドで最新化
      init();
    } else if (data.status === 'duplicate') {
      btnEl.innerText = '✓ 登録済み';
    } else {
      btnEl.disabled = false;
      btnEl.innerText = '＋ 予約待ちで追加';
      alert(data.message || data.error || '追加に失敗しました。');
    }
  } catch (e) {
    if (btnEl) {
      btnEl.disabled = false;
      btnEl.innerText = '＋ 予約待ちで追加';
    }
    alert('通信エラー: ' + e.message);
  }
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttr(str) {
  return String(str || '').replace(/'/g, "\\'");
}

init();
