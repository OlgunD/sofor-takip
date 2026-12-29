export const HAK = 90;
export const PENCERE = 180;
const GUN_MS = 86400000;

export const gunNo = (iso) => {
  const [y, a, g] = iso.split('-').map(Number);
  return Date.UTC(y, a - 1, g) / GUN_MS;
};
export const isoYap = (no) => new Date(no * GUN_MS).toISOString().slice(0, 10);
export const bugunNo = () => {
  const d = new Date();
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / GUN_MS;
};
export const trTarih = (iso) => (iso ? iso.split('-').reverse().join('.') : '-');

// "05.01.2026" -> "2026-01-05". Gecersiz tarihte null doner.
export const trdenIso = (metin) => {
  const m = /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(metin.trim());
  if (!m || Number(m[3]) < 2000) return null;
  const iso = `${m[3]}-${m[2]}-${m[1]}`;
  const d = new Date(`${iso}T00:00:00Z`);
  return !isNaN(d) && d.toISOString().slice(0, 10) === iso ? iso : null;
};
export const tarihMaskesi = (metin) => {
  const r = metin.replace(/\D/g, '').slice(0, 8);
  return [r.slice(0, 2), r.slice(2, 4), r.slice(4)].filter(Boolean).join('.');
};

export const tcGecerli = (tc) => {
  if (!/^[1-9]\d{10}$/.test(tc)) return false;
  const r = tc.split('').map(Number);
  const tek = r[0] + r[2] + r[4] + r[6] + r[8];
  const cift = r[1] + r[3] + r[5] + r[7];
  const onuncu = (((tek * 7 - cift) % 10) + 10) % 10;
  const onbirinci = r.slice(0, 10).reduce((a, b) => a + b, 0) % 10;
  return r[9] === onuncu && r[10] === onbirinci;
};

// Bir seferin surdugu gun (cikis ve donus gunleri dahil). Donus yoksa bugune kadar.
export const gunSayisi = (cikis, donus, bugun = bugunNo()) => {
  const bas = gunNo(cikis);
  const son = donus ? gunNo(donus) : bugun;
  return Math.max(1, son - bas + 1);
};

export const AB_DISI = ["ingiltere","sirbistan","bosna","makedonya","arnavutluk","karadag","kosova","turkiye","ukrayna","moldova","rusya","gurcistan","beyaz rusya","azerbaycan","ermenistan"];

export const ulkeNormal = (ad) => (ad || "").toLowerCase()
  .replace(/ı/g,"i").replace(/İ/g,"i").replace(/ş/g,"s").replace(/ğ/g,"g")
  .replace(/ü/g,"u").replace(/ö/g,"o").replace(/ç/g,"c").trim();

export const sayilmayanGun = (s) => (s.ab_disi_gun && s.ab_disi_gun > 0 ? s.ab_disi_gun : 0);

// seferler: [{ cikis: 'YYYY-AA-GG', donus: 'YYYY-AA-GG' | null }]
export function hesapla(seferler, bugun = bugunNo()) {
  const gunler = new Set(); // Set ayni gunu ikinci kez saymaz
  let yurtdisinda = false;
  for (const s of seferler) {
    const bas = gunNo(s.cikis);
    const son = s.donus ? Math.min(gunNo(s.donus), bugun) : bugun;
    if (!s.donus && bas <= bugun) yurtdisinda = true;
    const atla = sayilmayanGun(s);
    for (let g = Math.max(bas, bugun - PENCERE); g <= son - atla; g++) gunler.add(g);
  }
  const say = (son) => {
    let n = 0;
    for (let g = son - PENCERE + 1; g <= son; g++) if (gunler.has(g)) n++;
    return n;
  };
  const kullanilan = say(bugun);

  // Araliksiz en fazla kac gun daha kalabilir (eski gunler dustukce hak geri gelir)
  const ilk = gunler.has(bugun) ? bugun + 1 : bugun;
  let kesintisiz = 0;
  let n = say(ilk - 1);
  for (let g = ilk; ; g++) {
    n += 1 - (gunler.has(g - PENCERE) ? 1 : 0);
    if (n > HAK) break;
    kesintisiz++;
  }

  // Hakki dolan surucu disarida beklerse kac gun sonra yeniden girebilir
  const bozuk = kullanilan >= HAK;
  let duzelme = 0;
  if (bozuk) {
    let k = kullanilan;
    while (k >= HAK) {
      duzelme++;
      if (gunler.has(bugun + duzelme - PENCERE)) k--;
    }
  }
  return {
    kullanilan,
    kalan: Math.max(0, HAK - kullanilan),
    asim: Math.max(0, kullanilan - HAK),
    kesintisiz,
    bozuk,
    duzelme,
    duzelmeTarihi: bozuk ? isoYap(bugun + duzelme) : null,
    yurtdisinda,
  };
}
