// The Clockwork Lighthouse
// Petualangan point-and-click satu file: Wren, murid penjaga mercusuar,
// harus menyalakan kembali lampunya di malam badai sebelum kapal karam.
// Tanpa library, tanpa network — hanya canvas dan WebAudio.

'use strict';

const W = 1280;
const H = 720;
const MAX_MOVES = 30;

const canvas = document.getElementById('game');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');

// ---------------------------------------------------------------------------
// Item
// ---------------------------------------------------------------------------
const ITEMS = {
  notebook: {
    name: 'Buku Catatan Tua', short: 'Catatan',
    desc: 'Catatan tangan Marlow, penjaga mercusuar. Baris terakhirnya: "Sumbu dulu, lalu minyak. Naikkan lensa, baru api. Jangan dibalik — badai tidak menunggu."',
  },
  lantern: {
    name: 'Lentera Badai', short: 'Lentera',
    desc: 'Lentera kecil berkaca tebal. Apinya kecil tapi setia; cukup untuk melihat jalan di tangga batu yang licin.',
  },
  key: {
    name: 'Kunci Kuningan', short: 'Kunci',
    desc: 'Kunci kuningan yang dingin. Giginya sudah aus, tapi masih pas untuk satu lemari di cottage ini.',
  },
  crank: {
    name: 'Gagang Engkol', short: 'Engkol',
    desc: 'Gagang besi berkarat dengan pegangan kayu. Inilah yang memutar winch untuk menaikkan lensa Fresnel.',
  },
  matches: {
    name: 'Korek Api', short: 'Korek',
    desc: 'Kotak korek yang untungnya masih kering. Isinya tinggal beberapa batang — jangan disia-siakan.',
  },
  wick: {
    name: 'Sumbu Cadangan', short: 'Sumbu',
    desc: 'Sumbu baru yang masih bersih, digulung rapi. Inilah yang akan membawa api ke lampu mercusuar.',
  },
  oil: {
    name: 'Kaleng Minyak', short: 'Minyak',
    desc: 'Kaleng minyak lampu yang berat. Tutupnya rapat, isinya masih penuh.',
  },
  glass: {
    name: 'Kaca Laut', short: 'Kaca Laut',
    desc: 'Kepingan kaca laut yang dihaluskan ombak. Hijau pucat, berkilau saat kena cahaya — kenang-kenangan dari karang.',
  },
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
function freshFlags() {
  return {
    drawerOpen: false, keyTaken: false,
    paintingMoved: false, crankTaken: false,
    coatSearched: false, matchesTaken: false,
    cabinetUnlocked: false, wickTaken: false,
    tarpLifted: false, oilTaken: false,
    bellRung: false, gullGone: false, glassTaken: false,
    wickFitted: false, oilFilled: false,
    lensRaised: false, lampLit: false,
  };
}

const OPENING_TEXT = 'Badai menghantam mercusuar dan lampunya padam — kapal di luar sana menunggu cahaya. Marlow pergi dan akulah yang menjaga malam ini. Menurut buku catatannya: sumbu, minyak, lensa naik, baru api. Aku harus cepat.';

const state = {
  scene: 'cottage',
  moves: MAX_MOVES,
  score: 0,
  inv: ['notebook', 'lantern'],
  selected: null,
  hover: null,
  focusIdx: 0,
  dialog: { who: 'Wren', text: OPENING_TEXT },
  flags: freshFlags(),
  over: null, // null | 'win' | 'lose'
  mouse: { x: -1, y: -1 },
};

// ---------------------------------------------------------------------------
// Suara (WebAudio, disintesis — tanpa file audio)
// ---------------------------------------------------------------------------
let audioCtx = null;

function ensureAudio() {
  if (!audioCtx) {
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    } catch (err) {
      audioCtx = null;
    }
  }
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
}

function tone(freq, dur, type, vol, delay) {
  if (!audioCtx) return;
  const t0 = audioCtx.currentTime + (delay || 0);
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(vol || 0.12, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function sfx(name) {
  ensureAudio();
  if (!audioCtx) return;
  if (name === 'click') {
    tone(660, 0.06, 'square', 0.05);
  } else if (name === 'take') {
    tone(520, 0.08, 'sine', 0.12);
    tone(780, 0.1, 'sine', 0.12, 0.08);
  } else if (name === 'use') {
    tone(440, 0.09, 'triangle', 0.12);
    tone(660, 0.09, 'triangle', 0.12, 0.09);
    tone(880, 0.14, 'triangle', 0.12, 0.18);
  } else if (name === 'fail') {
    tone(140, 0.25, 'sawtooth', 0.07);
  } else if (name === 'win') {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'sine', 0.14, i * 0.13));
  } else if (name === 'lose') {
    [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'triangle', 0.12, i * 0.16));
  }
}

// ---------------------------------------------------------------------------
// Helper state
// ---------------------------------------------------------------------------
function say(who, text) {
  state.dialog = { who, text };
}

function has(id) {
  return state.inv.indexOf(id) !== -1;
}

function give(id) {
  if (!has(id)) state.inv.push(id);
}

function removeItem(id) {
  state.inv = state.inv.filter((x) => x !== id);
  if (state.selected === id) state.selected = null;
}

function addScore(n) {
  state.score += n;
}

function spendMove() {
  state.moves -= 1;
  if (state.moves <= 0 && !state.over) {
    state.moves = 0;
    state.over = 'lose';
    say('Badai', 'Langkah Wren habis. Cahaya tak pernah kembali — kapal itu hilang ditelan ombak.');
    sfx('lose');
  }
}

function takeItem(id, text) {
  give(id);
  addScore(10);
  spendMove();
  sfx('take');
  if (!state.over) say('Wren', text);
}

function goTo(scene, text) {
  state.scene = scene;
  state.focusIdx = 0;
  state.selected = null;
  state.hover = null;
  spendMove();
  sfx('click');
  if (!state.over) say('Wren', text);
}

function restart() {
  state.scene = 'cottage';
  state.moves = MAX_MOVES;
  state.score = 0;
  state.inv = ['notebook', 'lantern'];
  state.selected = null;
  state.hover = null;
  state.focusIdx = 0;
  state.over = null;
  state.flags = freshFlags();
  say('Wren', OPENING_TEXT);
}

// ---------------------------------------------------------------------------
// Hotspot per scene
// ---------------------------------------------------------------------------
const HOTSPOTS = {
  cottage: [
    { id: 'drawer', name: 'Laci Meja', x: 170, y: 350, w: 150, h: 110,
      look: 'Laci meja kerja Marlow. Kayunya melengkung karena lembap, dan gagangnya longgar. Sesuatu berdenting di dalam saat kugoyang.' },
    { id: 'painting', name: 'Lukisan Tua', x: 560, y: 148, w: 160, h: 150,
      look: 'Lukisan mercusuar di hari tenang — langitnya biru, lautnya datar. Bingkainya miring; seolah ada yang disembunyikan di baliknya.' },
    { id: 'coat', name: 'Mantel Marlow', x: 1010, y: 218, w: 130, h: 200,
      look: 'Mantel hujan Marlow yang berat dan masih basah. Sakunya menggembung — penjaga tua itu selalu menyimpan sesuatu di sana.' },
    { id: 'cabinet', name: 'Lemari Terkunci', x: 360, y: 176, w: 150, h: 250,
      look: 'Lemari persediaan yang terkunci rapat. Dari celah pintunya tercium bau minyak lampu dan kain bersih.' },
    { id: 'window', name: 'Jendela Hujan', x: 770, y: 140, w: 200, h: 150,
      look: 'Hujan menghantam kaca tanpa henti. Di luar sana, kapal itu masih bertahan di dekat karang, menunggu cahaya.' },
    { id: 'stairs', name: 'Tangga Naik', x: 1170, y: 190, w: 98, h: 320,
      look: 'Tangga batu melingkar menuju ruang lampu. Dingin lembap naik dari atas — lampu itu sudah lama padam.' },
    { id: 'door', name: 'Pintu ke Pantai', x: 36, y: 310, w: 100, h: 200,
      look: 'Pintu kayu menuju jalan tebing. Angin badai mendesah dari celahnya, membawa bau garam dan hujan.' },
  ],
  shore: [
    { id: 'boat', name: 'Perahu Dayung', x: 180, y: 330, w: 300, h: 140,
      look: 'Perahu dayung tua yang ditutup terpal. Terpalnya menggembung aneh di satu sisi — ada sesuatu di bawahnya.' },
    { id: 'bell', name: 'Lonceng Kabut', x: 640, y: 170, w: 110, h: 150,
      look: 'Lonceng kabut dari kuningan yang sudah hijau. Talinya menjuntai, menunggu ditarik.' },
    { id: 'reef', name: 'Karang', x: 900, y: 330, w: 280, h: 140,
      look: 'Karang hitam yang tajam. Di sela-selanya, sesuatu berkilau setiap kali kilat menyambar.' },
    { id: 'sea', name: 'Laut Badai', x: 60, y: 120, w: 420, h: 180,
      look: 'Laut bergolak dan menghantam karang. Kapal itu masih di sana — layarnya terkulai, menunggu cahaya mercusuar.' },
    { id: 'door', name: 'Pintu Mercusuar', x: 1150, y: 300, w: 110, h: 210,
      look: 'Pintu besi menuju menara. Dari celahnya terdengar tangga batu yang dingin dan sunyi.' },
  ],
  lamp: [
    { id: 'lamp', name: 'Lampu Mercusuar', x: 556, y: 176, w: 168, h: 220,
      look: 'Jantung menara ini. Lampunya dingin dan gelap; sumbu lamanya hangus, tangkinya kering.' },
    { id: 'winch', name: 'Winch Lensa', x: 176, y: 300, w: 150, h: 170,
      look: 'Winch besi untuk menaikkan lensa Fresnel. Porosnya berkarat, dan gagang engkolnya hilang entah ke mana.' },
    { id: 'lens', name: 'Lensa Fresnel', x: 556, y: 96, w: 168, h: 84,
      look: 'Lensa Fresnel yang besar, prismanya berdebu. Saat naik dan menyala, cahayanya bisa menembus badai.' },
    { id: 'logbook', name: 'Buku Log', x: 900, y: 300, w: 190, h: 120,
      look: 'Buku log Marlow yang terbuka. Catatan terakhirnya ditulis dengan tangan gemetar.' },
    { id: 'seawindow', name: 'Jendela Laut', x: 900, y: 110, w: 280, h: 160,
      look: 'Dari jendela ini laut terlihat jelas. Kapal itu masih bertahan — tapi tidak akan lama lagi.' },
    { id: 'stairsdown', name: 'Tangga Turun', x: 60, y: 380, w: 110, h: 130,
      look: 'Tangga batu turun kembali ke cottage. Suara hujan terdengar samar dari bawah.' },
  ],
};

function currentHotspots() {
  return HOTSPOTS[state.scene];
}

// ---------------------------------------------------------------------------
// Aksi hotspot (klik kiri tanpa item terpilih)
// ---------------------------------------------------------------------------
function describeLamp() {
  const f = state.flags;
  if (f.lampLit) {
    say('Wren', 'Lampu itu menyala terang — cahayanya menembus badai, memandu kapal pulang.');
  } else if (!f.wickFitted) {
    say('Wren', 'Lampu ini butuh sumbu baru dulu. Sumbu lamanya hangus tak bersisa.');
  } else if (!f.oilFilled) {
    say('Wren', 'Sumbu sudah terpasang. Sekarang tangkinya butuh minyak lampu.');
  } else if (!f.lensRaised) {
    say('Wren', 'Sumbu dan minyak sudah siap. Tinggal menaikkan lensa dengan engkol.');
  } else {
    say('Wren', 'Semua sudah siap — sumbu, minyak, lensa terangkat. Tinggal satu hal: api.');
  }
}

function useHotspot(h) {
  if (state.over) return;
  const f = state.flags;
  switch (h.id) {
    case 'drawer':
      if (f.keyTaken) {
        say('Wren', 'Laci itu sudah kosong. Hanya debu dan bau kayu tua yang tersisa.');
      } else {
        f.keyTaken = true;
        f.drawerOpen = true;
        takeItem('key', 'Di bawah tumpukan peta lama — kunci kuningan! Ini pasti kunci lemari persediaan.');
      }
      break;
    case 'painting':
      if (f.crankTaken) {
        say('Wren', 'Di balik lukisan hanya dinding batu yang dingin.');
      } else {
        f.crankTaken = true;
        f.paintingMoved = true;
        takeItem('crank', 'Lukisan itu bergeser — dan di baliknya tergantung gagang engkol winch yang hilang!');
      }
      break;
    case 'coat':
      if (f.matchesTaken) {
        say('Wren', 'Saku mantel sudah kosong. Marlow pasti menyimpan sisanya entah di mana.');
      } else {
        f.matchesTaken = true;
        f.coatSearched = true;
        takeItem('matches', 'Di saku dalam mantel — kotak korek api! Masih kering. Syukurlah.');
      }
      break;
    case 'cabinet':
      if (f.wickTaken) {
        say('Wren', 'Lemari persediaan sudah kosong. Sumbu cadangan sudah di tanganku.');
      } else if (!f.cabinetUnlocked) {
        say('Wren', 'Terkunci rapat. Aku butuh kunci kuningan untuk membuka lemari ini.');
        sfx('fail');
      } else {
        f.wickTaken = true;
        takeItem('wick', 'Di dalam lemari, terbungkus kain bersih — sumbu cadangan yang masih baru!');
      }
      break;
    case 'window':
      say('Wren', 'Hujan tak berhenti. Kapal itu masih di sana, menunggu cahaya yang belum kunyalakan.');
      break;
    case 'stairs':
      goTo('lamp', 'Tangga batu itu dingin dan licin. Di atas, ruang lampu menunggu dalam gelap.');
      break;
    case 'door':
      if (state.scene === 'cottage') {
        goTo('shore', 'Angin badai langsung menerpa wajahku begitu pintu terbuka. Jalan tebing licin dan gelap.');
      } else {
        goTo('lamp', 'Pintu besi itu berderit. Tangga menara menanti di dalam.');
      }
      break;
    case 'boat':
      if (f.oilTaken) {
        say('Wren', 'Perahu itu kosong sekarang — hanya air hujan dan bau terpal basah.');
      } else {
        f.oilTaken = true;
        f.tarpLifted = true;
        takeItem('oil', 'Di bawah terpal, tersembunyi dari hujan — kaleng minyak lampu yang masih penuh!');
      }
      break;
    case 'bell':
      if (f.bellRung) {
        say('Wren', 'Lonceng sudah kubunyikan. Suaranya masih bergema di antara tebing.');
      } else {
        f.bellRung = true;
        f.gullGone = true;
        spendMove();
        sfx('use');
        if (!state.over) say('Wren', 'DONG! Lonceng kabut bergema — dan camar yang menjaga karang itu terkejut lalu terbang pergi!');
      }
      break;
    case 'reef':
      if (f.glassTaken) {
        say('Wren', 'Karang itu kini hanya batu basah dan buih. Tidak ada lagi yang berkilau.');
      } else if (!f.gullGone) {
        say('Wren', 'Seekor camar besar bertengger di karang itu, mengawasi. Ia tidak akan membiarkanku mendekat.');
        sfx('fail');
      } else {
        f.glassTaken = true;
        give('glass');
        addScore(15);
        spendMove();
        sfx('take');
        if (!state.over) say('Wren', 'Di sela karang — kaca laut! Hijau pucat dan berkilau. Akan kusimpan sebagai kenang-kenangan.');
      }
      break;
    case 'sea':
      say('Wren', 'Ombak menghantam karang tanpa ampun. Kapal itu bertahan, tapi tidak akan lama tanpa cahaya.');
      break;
    case 'lamp':
      describeLamp();
      break;
    case 'winch':
      if (f.lensRaised) {
        say('Wren', 'Lensa sudah terangkat ke tempatnya. Winch itu kini diam, tugasnya selesai.');
      } else {
        say('Wren', 'Winch ini menaikkan lensa Fresnel — tapi gagangnya hilang. Aku butuh gagang engkol.');
      }
      break;
    case 'lens':
      if (f.lensRaised) {
        say('Wren', 'Lensa Fresnel sudah terangkat, prismanya siap menangkap api.');
      } else {
        say('Wren', 'Lensa itu masih turun, berdebu dan gelap. Winch di sampingku yang bisa mengangkatnya.');
      }
      break;
    case 'logbook':
      say('Catatan Marlow', '"Sumbu dulu, lalu minyak. Naikkan lensa, baru api. Jangan dibalik. Kapal di luar sana menunggu cahaya — jangan buat mereka menunggu terlalu lama."');
      break;
    case 'seawindow':
      say('Wren', 'Kapal itu masih di sana, layarnya terkulai di tengah badai. Sedikit lagi — cahaya akan segera kembali.');
      break;
    case 'stairsdown':
      goTo('cottage', 'Aku menuruni tangga batu kembali ke cottage yang hangat.');
      break;
    default:
      break;
  }
}

// ---------------------------------------------------------------------------
// Memakai item pada hotspot
// ---------------------------------------------------------------------------
function lightLamp() {
  const f = state.flags;
  removeItem('matches');
  addScore(25);
  spendMove();
  if (state.over === 'lose') state.over = null; // api di langkah terakhir tetap menyala
  f.lampLit = true;
  state.over = 'win';
  const bonus = 100 + state.moves * 5;
  addScore(bonus);
  sfx('win');
  say('Wren', 'Api menyambar sumbu — dan cahaya pun meledak menembus badai! Kapal itu akhirnya melihat jalan pulang.');
}

function useItemOn(h, itemId) {
  if (state.over) return;
  const f = state.flags;
  const name = ITEMS[itemId].name;

  if (h.id === 'cabinet' && itemId === 'key') {
    if (f.cabinetUnlocked) {
      say('Wren', 'Lemari itu sudah terbuka.');
      return;
    }
    f.cabinetUnlocked = true;
    spendMove();
    sfx('use');
    if (!state.over) say('Wren', 'Klik! Kunci kuningan itu berputar dengan mulus. Lemari persediaan kini terbuka.');
    return;
  }

  if (h.id === 'lamp' || h.id === 'winch') {
    if (itemId === 'wick' && h.id === 'lamp') {
      if (f.wickFitted) {
        say('Wren', 'Sumbu sudah terpasang.');
        return;
      }
      f.wickFitted = true;
      removeItem('wick');
      addScore(25);
      spendMove();
      sfx('use');
      if (!state.over) say('Wren', 'Sumbu cadangan terpasang rapi di tempatnya. Satu langkah selesai.');
      return;
    }
    if (itemId === 'oil' && h.id === 'lamp') {
      if (!f.wickFitted) {
        say('Wren', 'Minyak tanpa sumbu tidak ada gunanya. Pasang sumbunya dulu.');
        sfx('fail');
        return;
      }
      if (f.oilFilled) {
        say('Wren', 'Tangki sudah penuh.');
        return;
      }
      f.oilFilled = true;
      removeItem('oil');
      addScore(25);
      spendMove();
      sfx('use');
      if (!state.over) say('Wren', 'Minyak mengalir ke tangki sampai penuh. Bau minyak lampu memenuhi ruangan.');
      return;
    }
    if (itemId === 'crank') {
      if (!f.oilFilled) {
        say('Wren', 'Jangan dulu — tangki masih kosong. Isi minyak sebelum menaikkan lensa.');
        sfx('fail');
        return;
      }
      if (f.lensRaised) {
        say('Wren', 'Lensa sudah terangkat.');
        return;
      }
      f.lensRaised = true;
      removeItem('crank');
      addScore(25);
      spendMove();
      sfx('use');
      if (!state.over) say('Wren', 'Krek... krek... Winch berputar dan lensa Fresnel naik perlahan ke tempatnya!');
      return;
    }
    if (itemId === 'matches' && h.id === 'lamp') {
      if (!f.lensRaised) {
        say('Wren', 'Lensa masih turun — api akan sia-sia. Naikkan lensanya dulu.');
        sfx('fail');
        return;
      }
      lightLamp();
      return;
    }
  }

  sfx('fail');
  say('Wren', name + ' tidak cocok dipakai di ' + h.name.toLowerCase() + '.');
}

// ---------------------------------------------------------------------------
// Input: posisi, slot inventory, klik, keyboard
// ---------------------------------------------------------------------------
const SLOT_Y = 632;
const SLOT_SIZE = 76;

function slotCount() {
  return Math.max(6, state.inv.length);
}

// Posisi x slot ke-i. Bila isi satchel 6 atau kurang, jarak 92px dari x=240.
// Bila lebih, jarak mengecil supaya semua item tetap terlihat dan bisa diklik.
function slotX(i) {
  const n = slotCount();
  if (n <= 6) return 240 + i * 92;
  const step = Math.floor(552 / (n - 1));
  return 240 + i * step;
}

function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) * (W / r.width),
    y: (e.clientY - r.top) * (H / r.height),
  };
}

function hotspotAt(x, y) {
  const list = currentHotspots();
  for (let i = list.length - 1; i >= 0; i--) {
    const h = list[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
  }
  return null;
}

function slotAt(x, y) {
  for (let i = 0; i < state.inv.length; i++) {
    const sx = slotX(i);
    if (x >= sx && x <= sx + SLOT_SIZE && y >= SLOT_Y && y <= SLOT_Y + SLOT_SIZE) return i;
  }
  return -1;
}

function clickSlot(i) {
  const id = state.inv[i];
  if (!id) return;
  if (state.selected === id) {
    state.selected = null;
    say('Wren', ITEMS[id].desc);
  } else {
    state.selected = id;
    sfx('click');
    say('Wren', ITEMS[id].name + ' terpilih. Klik sesuatu untuk memakainya — atau klik lagi untuk membacanya.');
  }
}

function playAgainAt(x, y) {
  return x >= 540 && x <= 740 && y >= 470 && y <= 522;
}

canvas.addEventListener('mousemove', (e) => {
  const p = canvasPos(e);
  state.mouse = p;
  if (!state.over) state.hover = hotspotAt(p.x, p.y);
});

canvas.addEventListener('click', (e) => {
  ensureAudio();
  const p = canvasPos(e);
  if (state.over) {
    if (playAgainAt(p.x, p.y)) restart();
    return;
  }
  const slot = slotAt(p.x, p.y);
  if (slot >= 0) {
    clickSlot(slot);
    return;
  }
  const h = hotspotAt(p.x, p.y);
  if (!h) {
    state.selected = null;
    return;
  }
  if (state.selected) {
    const item = state.selected;
    state.selected = null;
    useItemOn(h, item);
  } else {
    sfx('click');
    useHotspot(h);
  }
});

canvas.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  ensureAudio();
  if (state.over) return;
  const p = canvasPos(e);
  const h = hotspotAt(p.x, p.y);
  if (h) say('Wren', h.look);
});

window.addEventListener('keydown', (e) => {
  ensureAudio();
  if (e.key === 'Tab') {
    e.preventDefault();
    const list = currentHotspots();
    const step = e.shiftKey ? list.length - 1 : 1;
    state.focusIdx = (state.focusIdx + step) % list.length;
    state.hover = list[state.focusIdx];
    return;
  }
  if (state.over) {
    if (e.key === 'Enter') restart();
    return;
  }
  if (e.key === 'Escape') {
    state.selected = null;
    return;
  }
  if (e.key === 'Enter') {
    const h = currentHotspots()[state.focusIdx];
    if (h) {
      if (state.selected) {
        const item = state.selected;
        state.selected = null;
        useItemOn(h, item);
      } else {
        sfx('click');
        useHotspot(h);
      }
    }
    return;
  }
  if (e.key === 'i' || e.key === 'I') {
    if (state.inv.length === 0) {
      say('Wren', 'Satchelku kosong.');
      return;
    }
    const names = state.inv.map((id) => ITEMS[id].name).join(', ');
    say('Wren', 'Isi satchelku: ' + names + '.');
    return;
  }
  if (/^[1-9]$/.test(e.key)) {
    const idx = parseInt(e.key, 10) - 1;
    if (idx < state.inv.length) clickSlot(idx);
  }
});

// ---------------------------------------------------------------------------
// Gambar: ikon item, bintang, Wren, scene
// ---------------------------------------------------------------------------
function drawStar(cx, cy, r) {
  ctx.beginPath();
  ctx.fillStyle = '#e8c96a';
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI / 4) * i - Math.PI / 2;
    const rr = i % 2 === 0 ? r : r * 0.45;
    const x = cx + Math.cos(ang) * rr;
    const y = cy + Math.sin(ang) * rr;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
}

function drawItemIcon(id, cx, cy, s) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = 2;
  if (id === 'notebook') {
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(-s / 2, -s / 2, s, s * 0.8);
    ctx.strokeStyle = '#e8c96a';
    ctx.strokeRect(-s / 2, -s / 2, s, s * 0.8);
    ctx.strokeStyle = '#f2e6b8';
    ctx.beginPath();
    ctx.moveTo(-s / 4, -s / 6); ctx.lineTo(s / 4, -s / 6);
    ctx.moveTo(-s / 4, s / 12); ctx.lineTo(s / 4, s / 12);
    ctx.stroke();
  } else if (id === 'lantern') {
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(0, 0, s * 0.32, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#8a6a2a';
    ctx.strokeRect(-s * 0.28, -s * 0.45, s * 0.56, s * 0.9);
    ctx.beginPath(); ctx.arc(0, -s * 0.45, s * 0.16, Math.PI, 0); ctx.stroke();
  } else if (id === 'key') {
    ctx.strokeStyle = '#e8c96a';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(-s * 0.2, 0, s * 0.22, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(s * 0.45, 0);
    ctx.moveTo(s * 0.3, 0); ctx.lineTo(s * 0.3, s * 0.18);
    ctx.stroke();
  } else if (id === 'crank') {
    ctx.strokeStyle = '#b8c0cc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-s * 0.35, s * 0.3);
    ctx.lineTo(-s * 0.35, -s * 0.3);
    ctx.lineTo(s * 0.35, -s * 0.3);
    ctx.stroke();
    ctx.fillStyle = '#7a5a34';
    ctx.fillRect(s * 0.2, -s * 0.45, s * 0.3, s * 0.3);
  } else if (id === 'matches') {
    ctx.fillStyle = '#a33c2e';
    ctx.fillRect(-s * 0.4, -s * 0.25, s * 0.8, s * 0.5);
    ctx.fillStyle = '#f2e6b8';
    ctx.fillRect(-s * 0.3, -s * 0.15, s * 0.6, s * 0.3);
    ctx.fillStyle = '#e8c96a';
    ctx.fillRect(-s * 0.3, -s * 0.05, s * 0.6, s * 0.08);
  } else if (id === 'wick') {
    ctx.strokeStyle = '#f2ead8';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(0, 0, s * 0.15, 0, Math.PI * 2); ctx.stroke();
  } else if (id === 'oil') {
    ctx.fillStyle = '#3a4a5a';
    ctx.fillRect(-s * 0.35, -s * 0.2, s * 0.7, s * 0.55);
    ctx.fillStyle = '#5a6a7a';
    ctx.beginPath();
    ctx.moveTo(s * 0.35, -s * 0.1);
    ctx.lineTo(s * 0.45, -s * 0.35);
    ctx.lineTo(s * 0.3, -s * 0.35);
    ctx.lineTo(s * 0.2, -s * 0.1);
    ctx.closePath();
    ctx.fill();
  } else if (id === 'glass') {
    ctx.fillStyle = '#5ec8a8';
    ctx.beginPath();
    ctx.moveTo(0, -s * 0.4);
    ctx.lineTo(s * 0.35, s * 0.3);
    ctx.lineTo(-s * 0.35, s * 0.3);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#d8fff2';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-s * 0.1, -s * 0.25); ctx.lineTo(s * 0.1, s * 0.15); ctx.stroke();
  }
  ctx.restore();
}

function drawWren(x, baseY, now) {
  const bob = Math.sin(now / 500) * 2;
  const y = baseY + bob;
  ctx.save();
  // Jubah bertudung
  ctx.fillStyle = '#23484a';
  ctx.beginPath();
  ctx.moveTo(x - 26, y);
  ctx.lineTo(x - 18, y - 78);
  ctx.lineTo(x - 10, y - 96);
  ctx.lineTo(x + 10, y - 96);
  ctx.lineTo(x + 18, y - 78);
  ctx.lineTo(x + 26, y);
  ctx.closePath();
  ctx.fill();
  // Tudung
  ctx.fillStyle = '#1b383b';
  ctx.beginPath();
  ctx.arc(x, y - 92, 17, 0, Math.PI * 2);
  ctx.fill();
  // Wajah dalam bayangan tudung
  ctx.fillStyle = '#d8b48f';
  ctx.beginPath();
  ctx.arc(x, y - 88, 10, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1b383b';
  ctx.beginPath();
  ctx.arc(x, y - 92, 11, Math.PI * 1.05, Math.PI * 1.95);
  ctx.fill();
  // Satchel di pinggang
  ctx.fillStyle = '#7a5a34';
  ctx.fillRect(x + 14, y - 52, 16, 20);
  ctx.strokeStyle = '#4a3220';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x - 14, y - 88);
  ctx.lineTo(x + 20, y - 44);
  ctx.stroke();
  // Lentera badai di tangan
  const glow = ctx.createRadialGradient(x - 30, y - 46, 2, x - 30, y - 46, 26);
  glow.addColorStop(0, 'rgba(255, 215, 106, 0.85)');
  glow.addColorStop(1, 'rgba(255, 215, 106, 0)');
  ctx.fillStyle = glow;
  ctx.beginPath(); ctx.arc(x - 30, y - 46, 26, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#d8a33c';
  ctx.fillRect(x - 36, y - 54, 12, 16);
  ctx.strokeStyle = '#8a6a2a';
  ctx.strokeRect(x - 36, y - 54, 12, 16);
  ctx.restore();
}

function drawRain(x0, y0, x1, y1, n, seed) {
  ctx.save();
  ctx.strokeStyle = 'rgba(180, 205, 230, 0.5)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const rx = x0 + ((i * 37 + seed) % Math.max(1, (x1 - x0)));
    const ry = y0 + ((i * 53 + seed * 2) % Math.max(1, (y1 - y0)));
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - 5, ry + 12);
  }
  ctx.stroke();
  ctx.restore();
}

function drawCottage(now) {
  // Dinding kayu
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(0, 44, W, 496);
  ctx.strokeStyle = '#54371f';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let y = 84; y < 540; y += 40) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  ctx.stroke();
  // Lantai
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(0, 470, W, 70);
  // Karpet
  ctx.fillStyle = '#7a2e2e';
  ctx.beginPath();
  ctx.ellipse(640, 505, 220, 22, 0, 0, Math.PI * 2);
  ctx.fill();
  // Jendela hujan
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(762, 132, 216, 166);
  ctx.fillStyle = '#2c3e55';
  ctx.fillRect(770, 140, 200, 150);
  drawRain(770, 140, 970, 290, 26, 7);
  ctx.strokeStyle = '#3a2a1a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(870, 140); ctx.lineTo(870, 290);
  ctx.moveTo(770, 215); ctx.lineTo(970, 215);
  ctx.stroke();
  // Lukisan tua (bingkai + mercusuar mini)
  ctx.fillStyle = '#c8a24a';
  ctx.fillRect(552, 140, 176, 166);
  ctx.fillStyle = '#8fb8d8';
  ctx.fillRect(560, 148, 160, 150);
  ctx.fillStyle = '#2e5a7a';
  ctx.fillRect(560, 248, 160, 50);
  ctx.fillStyle = '#e8e0cc';
  ctx.fillRect(632, 178, 16, 70);
  ctx.fillStyle = '#c0392b';
  ctx.beginPath();
  ctx.moveTo(628, 178); ctx.lineTo(652, 178); ctx.lineTo(640, 160);
  ctx.closePath();
  ctx.fill();
  if (state.flags.paintingMoved) {
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(560, 148, 26, 150);
  }
  // Lemari terkunci
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(360, 176, 150, 250);
  ctx.strokeStyle = '#2e1f12';
  ctx.lineWidth = 3;
  ctx.strokeRect(360, 176, 150, 250);
  ctx.beginPath();
  ctx.moveTo(435, 176); ctx.lineTo(435, 426);
  ctx.stroke();
  ctx.fillStyle = state.flags.cabinetUnlocked ? '#e8c96a' : '#c8a24a';
  ctx.beginPath();
  ctx.arc(452, 300, 7, 0, Math.PI * 2);
  ctx.fill();
  // Meja + laci
  ctx.fillStyle = '#5a3a22';
  ctx.fillRect(160, 340, 170, 16);
  ctx.fillRect(170, 356, 14, 100);
  ctx.fillRect(306, 356, 14, 100);
  ctx.fillStyle = '#6b4a2f';
  if (state.flags.drawerOpen) {
    ctx.fillRect(180, 372, 130, 44);
    ctx.fillStyle = '#2a1c10';
    ctx.fillRect(184, 376, 122, 36);
  } else {
    ctx.fillRect(180, 356, 130, 44);
  }
  ctx.fillStyle = '#c8a24a';
  ctx.fillRect(232, 372, 26, 8);
  // Mantel di gantungan
  ctx.strokeStyle = '#2e1f12';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(1075, 200); ctx.lineTo(1075, 218);
  ctx.stroke();
  ctx.fillStyle = '#2e3a2e';
  ctx.beginPath();
  ctx.moveTo(1040, 230);
  ctx.lineTo(1010, 418);
  ctx.lineTo(1140, 418);
  ctx.lineTo(1110, 230);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#223022';
  ctx.fillRect(1042, 300, 66, 26);
  // Tangga naik
  ctx.fillStyle = '#3a2a1a';
  for (let i = 0; i < 6; i++) {
    ctx.fillRect(1170 + i * 4, 480 - i * 52, 98 - i * 4, 14);
  }
  // Pintu ke pantai
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(36, 310, 100, 200);
  ctx.strokeStyle = '#2e1f12';
  ctx.lineWidth = 3;
  ctx.strokeRect(36, 310, 100, 200);
  ctx.fillStyle = '#c8a24a';
  ctx.beginPath();
  ctx.arc(122, 410, 6, 0, Math.PI * 2);
  ctx.fill();
  drawWren(640, 500, now);
}

function drawShore(now) {
  // Langit badai
  ctx.fillStyle = '#1d2b3a';
  ctx.fillRect(0, 44, W, 260);
  ctx.fillStyle = '#26394e';
  ctx.beginPath();
  ctx.ellipse(300, 110, 180, 34, 0, 0, Math.PI * 2);
  ctx.ellipse(820, 90, 220, 40, 0, 0, Math.PI * 2);
  ctx.fill();
  // Laut
  ctx.fillStyle = '#16324a';
  ctx.fillRect(0, 300, W, 240);
  ctx.strokeStyle = '#7fa8c8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let wx = 0; wx < W; wx += 40) {
    ctx.moveTo(wx, 340 + Math.sin((wx + now / 60) / 60) * 8);
    ctx.quadraticCurveTo(wx + 20, 330 + Math.sin((wx + now / 60) / 60) * 8, wx + 40, 340 + Math.sin((wx + now / 60) / 60) * 8);
  }
  ctx.stroke();
  ctx.beginPath();
  for (let wx = 0; wx < W; wx += 50) {
    ctx.moveTo(wx, 430 + Math.cos((wx + now / 80) / 70) * 10);
    ctx.quadraticCurveTo(wx + 25, 420 + Math.cos((wx + now / 80) / 70) * 10, wx + 50, 430 + Math.cos((wx + now / 80) / 70) * 10);
  }
  ctx.stroke();
  // Kapal di kejauhan
  ctx.fillStyle = '#0e1c2a';
  ctx.beginPath();
  ctx.moveTo(180, 210); ctx.lineTo(340, 210); ctx.lineTo(310, 240); ctx.lineTo(210, 240);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(250, 150, 6, 62);
  ctx.fillStyle = '#31465e';
  ctx.beginPath();
  ctx.moveTo(256, 155); ctx.lineTo(300, 195); ctx.lineTo(256, 195);
  ctx.closePath();
  ctx.fill();
  // Jalan tebing
  ctx.fillStyle = '#5a4a33';
  ctx.fillRect(0, 470, W, 70);
  // Perahu dayung + terpal
  ctx.fillStyle = '#4a3220';
  ctx.beginPath();
  ctx.moveTo(180, 360); ctx.lineTo(480, 360); ctx.lineTo(450, 430); ctx.lineTo(210, 430);
  ctx.closePath();
  ctx.fill();
  if (state.flags.tarpLifted) {
    ctx.fillStyle = '#7a6a4a';
    ctx.beginPath();
    ctx.moveTo(430, 380); ctx.lineTo(500, 420); ctx.lineTo(470, 450); ctx.lineTo(420, 420);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.fillStyle = '#7a6a4a';
    ctx.beginPath();
    ctx.moveTo(180, 360); ctx.lineTo(480, 360); ctx.lineTo(440, 330); ctx.lineTo(220, 330);
    ctx.closePath();
    ctx.fill();
  }
  // Lonceng kabut
  ctx.fillStyle = '#3a2a1a';
  ctx.fillRect(688, 170, 14, 150);
  ctx.fillStyle = '#c8a24a';
  ctx.beginPath();
  ctx.moveTo(650, 230);
  ctx.quadraticCurveTo(650, 180, 695, 175);
  ctx.quadraticCurveTo(740, 180, 740, 230);
  ctx.lineTo(740, 240);
  ctx.lineTo(650, 240);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#8a6a2a';
  ctx.beginPath(); ctx.arc(695, 245, 6, 0, Math.PI * 2); ctx.fill();
  // Karang + camar
  ctx.fillStyle = '#22262e';
  ctx.beginPath();
  ctx.moveTo(900, 470); ctx.lineTo(940, 360); ctx.lineTo(990, 400); ctx.lineTo(1030, 340);
  ctx.lineTo(1090, 390); ctx.lineTo(1130, 350); ctx.lineTo(1180, 470);
  ctx.closePath();
  ctx.fill();
  if (!state.flags.gullGone) {
    ctx.fillStyle = '#e8e8e8';
    ctx.beginPath();
    ctx.ellipse(1040, 335, 16, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(1054, 328, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#e8a33c';
    ctx.beginPath();
    ctx.moveTo(1060, 328); ctx.lineTo(1068, 330); ctx.lineTo(1060, 332);
    ctx.closePath();
    ctx.fill();
  } else if (!state.flags.glassTaken) {
    ctx.fillStyle = '#5ec8a8';
    drawStar(1030, 420, 10);
  }
  // Pintu mercusuar (menara batu di kanan)
  ctx.fillStyle = '#4a4a52';
  ctx.fillRect(1150, 260, 110, 250);
  ctx.fillStyle = '#2e2e34';
  ctx.fillRect(1150, 300, 110, 210);
  ctx.strokeStyle = '#c8a24a';
  ctx.lineWidth = 3;
  ctx.strokeRect(1150, 300, 110, 210);
  ctx.fillStyle = '#c8a24a';
  ctx.beginPath();
  ctx.arc(1240, 405, 6, 0, Math.PI * 2);
  ctx.fill();
  drawRain(0, 44, W, 300, 40, 11);
  drawWren(600, 500, now);
}

function drawLampRoom(now) {
  // Dinding batu
  ctx.fillStyle = '#5a5a60';
  ctx.fillRect(0, 44, W, 496);
  ctx.strokeStyle = '#46464c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let y = 100; y < 540; y += 56) {
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
  }
  for (let y = 100; y < 540; y += 56) {
    for (let x = ((y / 56) % 2) * 60; x < W; x += 120) {
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + 56);
    }
  }
  ctx.stroke();
  // Lantai
  ctx.fillStyle = '#3a3a40';
  ctx.fillRect(0, 470, W, 70);
  // Jendela laut
  ctx.fillStyle = '#2e2e34';
  ctx.fillRect(892, 102, 296, 176);
  ctx.fillStyle = '#16324a';
  ctx.fillRect(900, 110, 280, 160);
  ctx.strokeStyle = '#7fa8c8';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(900, 200);
  ctx.quadraticCurveTo(970, 185, 1040, 200);
  ctx.quadraticCurveTo(1110, 215, 1180, 200);
  ctx.stroke();
  ctx.fillStyle = '#0e1c2a';
  ctx.beginPath();
  ctx.moveTo(980, 180); ctx.lineTo(1060, 180); ctx.lineTo(1045, 200); ctx.lineTo(995, 200);
  ctx.closePath();
  ctx.fill();
  // Tangga turun
  ctx.fillStyle = '#2e2e34';
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(60 + i * 6, 480 - i * 26, 110 - i * 6, 12);
  }
  // Winch
  ctx.fillStyle = '#3a3a40';
  ctx.fillRect(176, 300, 150, 170);
  ctx.strokeStyle = '#8a8a92';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(251, 385, 42, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(251, 343); ctx.lineTo(251, 427);
  ctx.moveTo(209, 385); ctx.lineTo(293, 385);
  ctx.stroke();
  ctx.fillStyle = '#c8a24a';
  ctx.beginPath();
  ctx.arc(251, 385, 10, 0, Math.PI * 2);
  ctx.fill();
  if (!state.flags.lensRaised) {
    ctx.strokeStyle = '#b8c0cc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(293, 385); ctx.lineTo(320, 360);
    ctx.stroke();
  }
  // Buku log terbuka
  ctx.fillStyle = '#6b4a2f';
  ctx.fillRect(900, 330, 190, 16);
  ctx.fillStyle = '#e8e0cc';
  ctx.beginPath();
  ctx.moveTo(910, 330); ctx.lineTo(995, 300); ctx.lineTo(995, 330);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(1080, 330); ctx.lineTo(995, 300); ctx.lineTo(995, 330);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#5a5a5a';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(925, 318); ctx.lineTo(985, 312);
  ctx.moveTo(925, 324); ctx.lineTo(985, 318);
  ctx.moveTo(1005, 312); ctx.lineTo(1065, 318);
  ctx.moveTo(1005, 318); ctx.lineTo(1065, 324);
  ctx.stroke();
  // Lensa Fresnel (naik / turun)
  const lensY = state.flags.lensRaised ? 56 : 96;
  ctx.fillStyle = '#8fb8d8';
  ctx.beginPath();
  ctx.ellipse(640, lensY + 42, 84, 42, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e8e0cc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.ellipse(640, lensY + 42, 60, 30, 0, 0, Math.PI * 2);
  ctx.ellipse(640, lensY + 42, 34, 17, 0, 0, Math.PI * 2);
  ctx.stroke();
  // Lampu: alas kuningan, tangki, kaca
  ctx.fillStyle = '#8a6a2a';
  ctx.fillRect(600, 360, 80, 36);
  ctx.fillStyle = '#3a3a40';
  ctx.fillRect(576, 300, 128, 60);
  if (state.flags.oilFilled) {
    ctx.fillStyle = '#2e4a2e';
    ctx.fillRect(584, 320, 112, 32);
  }
  ctx.fillStyle = 'rgba(200, 220, 240, 0.35)';
  ctx.fillRect(576, 220, 128, 80);
  ctx.strokeStyle = '#c8a24a';
  ctx.lineWidth = 4;
  ctx.strokeRect(576, 220, 128, 80);
  if (state.flags.wickFitted) {
    ctx.strokeStyle = '#f2ead8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(640, 260); ctx.lineTo(640, 240);
    ctx.stroke();
  }
  if (state.flags.lampLit) {
    const glow = ctx.createRadialGradient(640, 250, 4, 640, 250, 90);
    glow.addColorStop(0, 'rgba(255, 215, 106, 0.95)');
    glow.addColorStop(1, 'rgba(255, 215, 106, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(640, 250, 90, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd76a';
    ctx.beginPath(); ctx.arc(640, 250, 18, 0, Math.PI * 2); ctx.fill();
  }
  drawWren(400, 500, now);
}

function drawBeam(now) {
  const cx = 640;
  const cy = 250;
  ctx.save();
  ctx.globalAlpha = 0.3 + 0.08 * Math.sin(now / 400);
  ctx.fillStyle = '#ffd76a';
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(60, 130);
  ctx.lineTo(60, 330);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(1220, 130);
  ctx.lineTo(1220, 330);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawScene(now) {
  if (state.scene === 'cottage') drawCottage(now);
  else if (state.scene === 'shore') drawShore(now);
  else drawLampRoom(now);
  if (state.scene === 'lamp' && state.flags.lampLit && state.flags.lensRaised) drawBeam(now);
}

// ---------------------------------------------------------------------------
// UI: bar atas, dialog, inventory, penanda hotspot, overlay akhir
// ---------------------------------------------------------------------------
function wrapText(text, x, y, maxW, lh) {
  const words = text.split(' ');
  let line = '';
  let yy = y;
  for (let i = 0; i < words.length; i++) {
    const test = line ? line + ' ' + words[i] : words[i];
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, yy);
      line = words[i];
      yy += lh;
    } else {
      line = test;
    }
  }
  ctx.fillText(line, x, yy);
}

function drawTopBar() {
  ctx.fillStyle = '#101c2e';
  ctx.fillRect(0, 0, W, 44);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#e8c96a';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.textAlign = 'left';
  ctx.fillText('The Clockwork Lighthouse', 16, 23);
  ctx.fillStyle = '#cfe3f5';
  ctx.font = '16px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText('Nyalakan lampu sebelum kapal karam', W / 2, 23);
  ctx.textAlign = 'right';
  ctx.fillStyle = state.moves <= 5 ? '#ff6b5e' : '#e8c96a';
  ctx.font = 'bold 16px Georgia, serif';
  ctx.fillText('Storm in ' + state.moves + ' moves · Score ' + state.score, W - 16, 23);
}

function drawDialog() {
  ctx.fillStyle = '#1a2b40';
  ctx.fillRect(0, 540, W, 82);
  ctx.strokeStyle = '#e8c96a';
  ctx.lineWidth = 1;
  ctx.strokeRect(0.5, 540.5, W - 1, 81);
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8c96a';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText(state.dialog.who, 20, 566);
  ctx.fillStyle = '#eef4fa';
  ctx.font = '16px Georgia, serif';
  wrapText(state.dialog.text, 20, 588, W - 40, 20);
}

function drawInventory() {
  ctx.fillStyle = '#14100a';
  ctx.fillRect(0, 622, W, 98);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#e8c96a';
  ctx.font = 'bold 15px Georgia, serif';
  ctx.fillText('SATCHEL', 20, 652);
  ctx.fillStyle = '#9fb4c8';
  ctx.font = '13px Georgia, serif';
  ctx.fillText('Klik item: pilih · klik lagi: baca', 20, 676);
  ctx.fillText('Klik kanan: lihat · klik kiri: pakai', 20, 696);
  const n = slotCount();
  for (let i = 0; i < n; i++) {
    const sx = slotX(i);
    const sy = SLOT_Y;
    ctx.fillStyle = '#232a35';
    ctx.fillRect(sx, sy, SLOT_SIZE, SLOT_SIZE);
    const isSel = state.inv[i] && state.selected === state.inv[i];
    ctx.strokeStyle = isSel ? '#e8c96a' : '#4a5568';
    ctx.lineWidth = isSel ? 3 : 1;
    ctx.strokeRect(sx, sy, SLOT_SIZE, SLOT_SIZE);
    const id = state.inv[i];
    if (id) {
      drawItemIcon(id, sx + SLOT_SIZE / 2, sy + 32, 30);
      ctx.fillStyle = '#dfe9f2';
      ctx.font = '11px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(ITEMS[id].short, sx + SLOT_SIZE / 2, sy + 68);
    } else {
      ctx.fillStyle = '#5a6a7d';
      ctx.font = '11px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(i + 1), sx + SLOT_SIZE / 2, sy + 44);
    }
  }
}

function drawMarkers(now) {
  if (state.over) return;
  const pulse = 0.55 + 0.35 * Math.sin(now / 280);
  const list = currentHotspots();
  list.forEach((h, i) => {
    ctx.save();
    ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#e8c96a';
    ctx.lineWidth = 2;
    ctx.strokeRect(h.x, h.y, h.w, h.h);
    drawStar(h.x + h.w - 8, h.y + 8, 9);
    ctx.restore();
    if (state.focusIdx === i) {
      ctx.save();
      ctx.strokeStyle = '#ffffff';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 2;
      ctx.strokeRect(h.x - 4, h.y - 4, h.w + 8, h.h + 8);
      ctx.restore();
    }
  });
  if (state.hover) {
    let label = state.hover.name;
    if (state.selected) label += ' — use ' + ITEMS[state.selected].name;
    ctx.font = '14px Georgia, serif';
    const tw = ctx.measureText(label).width + 20;
    const mx = Math.min(state.mouse.x + 14, W - tw - 8);
    const my = Math.min(state.mouse.y + 14, 516);
    ctx.fillStyle = 'rgba(10, 16, 26, 0.92)';
    ctx.fillRect(mx, my, tw, 26);
    ctx.strokeStyle = '#e8c96a';
    ctx.lineWidth = 1;
    ctx.strokeRect(mx, my, tw, 26);
    ctx.fillStyle = '#f2e6b8';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, mx + 10, my + 14);
  }
}

function drawEndOverlay() {
  ctx.fillStyle = 'rgba(5, 8, 14, 0.82)';
  ctx.fillRect(0, 0, W, H);
  const win = state.over === 'win';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = win ? '#e8c96a' : '#ff6b5e';
  ctx.font = 'bold 44px Georgia, serif';
  ctx.fillText(win ? 'CAHAYA KEMBALI!' : 'BADAI MENANG', W / 2, 330);
  ctx.fillStyle = '#eef4fa';
  ctx.font = '20px Georgia, serif';
  ctx.fillText(
    win
      ? 'Kapal itu melihat cahaya dan berbelok menjauhi karang. Marlow pasti bangga.'
      : 'Cahaya tak pernah kembali — kapal itu hilang ditelan badai.',
    W / 2, 380
  );
  ctx.fillText('Score: ' + state.score + '   ·   Sisa langkah: ' + state.moves, W / 2, 420);
  ctx.fillStyle = '#e8c96a';
  ctx.fillRect(540, 470, 200, 52);
  ctx.fillStyle = '#14100a';
  ctx.font = 'bold 18px Georgia, serif';
  ctx.fillText('Play again (Enter)', 640, 497);
}

// ---------------------------------------------------------------------------
// Loop utama
// ---------------------------------------------------------------------------
function render(now) {
  ctx.clearRect(0, 0, W, H);
  drawScene(now);
  drawMarkers(now);
  drawTopBar();
  drawDialog();
  drawInventory();
  if (state.over) drawEndOverlay();
  requestAnimationFrame(render);
}

// ---------------------------------------------------------------------------
// Staging screenshot (?shot=start|play|end)
// ---------------------------------------------------------------------------
function applyShot() {
  const params = new URLSearchParams(window.location.search);
  const shot = params.get('shot');
  if (shot === 'play') {
    state.scene = 'lamp';
    state.moves = 18;
    state.score = 120;
    state.inv = ['notebook', 'lantern', 'crank', 'matches', 'glass'];
    Object.assign(state.flags, {
      keyTaken: true, drawerOpen: true, crankTaken: true, paintingMoved: true,
      matchesTaken: true, coatSearched: true, cabinetUnlocked: true, wickTaken: true,
      oilTaken: true, tarpLifted: true, bellRung: true, gullGone: true, glassTaken: true,
      wickFitted: true, oilFilled: true, lensRaised: false, lampLit: false,
    });
    say('Wren', 'Sumbu terpasang, minyak penuh — tinggal menaikkan lensa, lalu api. Kapal itu masih menunggu.');
  } else if (shot === 'end') {
    state.scene = 'lamp';
    state.moves = 9;
    state.score = 235;
    state.inv = ['notebook', 'lantern', 'glass'];
    Object.assign(state.flags, {
      keyTaken: true, drawerOpen: true, crankTaken: true, paintingMoved: true,
      matchesTaken: true, coatSearched: true, cabinetUnlocked: true, wickTaken: true,
      oilTaken: true, tarpLifted: true, bellRung: true, gullGone: true, glassTaken: true,
      wickFitted: true, oilFilled: true, lensRaised: true, lampLit: true,
    });
    state.over = 'win';
    say('Wren', 'Api menyambar sumbu — dan cahaya pun meledak menembus badai! Kapal itu akhirnya melihat jalan pulang.');
  }
}

// ---------------------------------------------------------------------------
// Hook read-only untuk playtest otomatis
// ---------------------------------------------------------------------------
window.__clockwork = {
  getState: () => ({
    scene: state.scene,
    moves: state.moves,
    score: state.score,
    inv: state.inv.slice(),
    over: state.over,
    flags: Object.assign({}, state.flags),
  }),
};

applyShot();
requestAnimationFrame(render);
