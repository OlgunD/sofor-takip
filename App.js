import 'expo-sqlite/localStorage/install';
import { createElement as h, useCallback, useEffect, useMemo, useState } from 'react';
import * as FileSystem from 'expo-file-system/legacy';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as XLSX from 'xlsx';
import {
  ActivityIndicator, Alert, AppState, FlatList, KeyboardAvoidingView, Platform,
  Pressable, ScrollView, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { createClient } from '@supabase/supabase-js';
import {
  HAK, PENCERE, bugunNo, gunNo, gunSayisi, hesapla, isoYap, tarihMaskesi, tcGecerli, trTarih, trdenIso,
} from './hesap';

// ===== SADECE BU 3 SATIRI DEGISTIRIN =====
const SUPABASE_URL = 'https://lfnhphpaluelmexawrtv.supabase.co';
const SUPABASE_KEY = 'sb_publishable_37vmWjCoXzhfxwrQG0NokA_rX5UtHaE';
const ALAN_ADI = 'evl-nakliyat.com'; // size ait alan adi; sonradan degistirmeyin
// =========================================

const sb = createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { storage: localStorage, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
});
AppState.addEventListener('change', (durum) => {
  if (durum === 'active') sb.auth.startAutoRefresh(); else sb.auth.stopAutoRefresh();
});
const eposta = (tc) => `${tc}@${ALAN_ADI}`;
const uyar = (mesaj, baslik = 'Uyarı') => Alert.alert(baslik, mesaj);
const sor = (mesaj, tamam) =>
  Alert.alert('Emin misiniz?', mesaj, [
    { text: 'Vazgeç', style: 'cancel' },
    { text: 'Evet', style: 'destructive', onPress: tamam },
  ]);

function Dugme({ yazi, onPress, renk = '#1d4ed8', kapali = false }) {
  return h(Pressable, { onPress, disabled: kapali, accessibilityRole: 'button',
    style: [s.dugme, { backgroundColor: renk, opacity: kapali ? 0.5 : 1 }] },
  h(Text, { style: s.dugmeYazi }, yazi));
}
function Alan({ etiket, ...ozellik }) {
  return h(View, { style: s.alan },
    h(Text, { style: s.etiket }, etiket),
    h(TextInput, { style: s.girdi, placeholderTextColor: '#94a3b8', autoCorrect: false,
      accessibilityLabel: etiket, ...ozellik }));
}
function TarihAlani({ etiket, deger, degistir }) {
  return h(Alan, { etiket, value: deger, placeholder: 'GG.AA.YYYY', keyboardType: 'number-pad',
    maxLength: 10, onChangeText: (t) => degistir(tarihMaskesi(t)) });
}

function Giris() {
  const [kayit, setKayit] = useState(false);
  const [tc, setTc] = useState('');
  const [ad, setAd] = useState('');
  const [sifre, setSifre] = useState('');
  const [sifre2, setSifre2] = useState('');
  const [kod, setKod] = useState('');
  const [mesgul, setMesgul] = useState(false);

  const gonder = async () => {
    if (!tcGecerli(tc)) return uyar('TC kimlik numarası hatalı.');
    if (sifre.length < 6) return uyar('Şifre en az 6 karakter olmalı.');
    if (kayit && ad.trim().length < 3) return uyar('İsim ve soy isminizi yazın.');
    if (kayit && sifre !== sifre2) return uyar('Şifreler aynı değil.');
    if (kayit && !kod.trim()) return uyar('Şirket kodunu yazın.');
    setMesgul(true);
    try {
      if (kayit) {
        const { data, error } = await sb.auth.signUp({ email: eposta(tc), password: sifre,
          options: { data: { ad_soyad: ad.trim(), kod: kod.trim() } } });
        if (error) uyar(/already/i.test(error.message)
          ? 'Bu TC ile kayıt var. Giriş yapın.'
          : `Kayıt olmadı. Şirket kodunu kontrol edin.\n(${error.message})`);
        else if (!data.session) uyar('Supabase ayarlarında "Confirm email" kapatılmalı.');
      } else {
        const { error } = await sb.auth.signInWithPassword({ email: eposta(tc), password: sifre });
        if (error) uyar(/invalid login/i.test(error.message)
          ? 'TC veya şifre yanlış. Şifrenizi unuttuysanız yöneticinizi arayın.'
          : `Giriş yapılamadı: ${error.message}`);
      }
    } catch {
      uyar('İnternet bağlantınızı kontrol edin.');
    } finally {
      setMesgul(false);
    }
  };

  return h(ScrollView, { contentContainerStyle: s.icerik, keyboardShouldPersistTaps: 'handled' },
    h(Text, { style: s.baslik }, 'Sürücü Oturum Takibi'),
    h(View, { style: s.kart },
      h(Alan, { etiket: 'TC Kimlik No', value: tc, keyboardType: 'number-pad', maxLength: 11,
        onChangeText: (t) => setTc(t.replace(/\D/g, '')) }),
      kayit && h(Alan, { etiket: 'İsim Soy isim', value: ad, onChangeText: setAd, autoCapitalize: 'words' }),
      h(Alan, { etiket: 'Şifre', value: sifre, onChangeText: setSifre, secureTextEntry: true, autoCapitalize: 'none' }),
      kayit && h(Alan, { etiket: 'Şifre (tekrar)', value: sifre2, onChangeText: setSifre2, secureTextEntry: true, autoCapitalize: 'none' }),
      kayit && h(Alan, { etiket: 'Şirket kodu', value: kod, onChangeText: setKod, autoCapitalize: 'none' }),
      h(Dugme, { yazi: mesgul ? 'Bekleyin...' : kayit ? 'Kayıt Ol' : 'Giriş Yap', onPress: gonder, kapali: mesgul }),
      h(Dugme, { yazi: kayit ? 'Hesabım var, giriş yap' : 'İlk kez giriyorum, kayıt ol',
        renk: '#475569', kapali: mesgul, onPress: () => setKayit(!kayit) })));
}

const durumYazi = (x) => {
  if (x.sonuc.asim > 0) return x.sonuc.yurtdisinda ? 'oturumu bozuk (yurtdışında)' : 'oturumu bozuk';
  if (x.sonuc.bozuk) return 'hakkı doldu';
  if (x.sonuc.kalan <= 15) return 'az kaldı';
  if (x.sonuc.yurtdisinda) return 'yurtdışında';
  return 'normal';
};
const vizeYazi = (x) => {
  const v = x.vize_bitis ? gunNo(x.vize_bitis) - bugunNo() : null;
  if (v === null) return 'girilmemiş';
  return v < 0 ? 'BİTMİŞ' : v + ' gün kaldı';
};
const TABLO = (liste) => [
  ['TC Kimlik No', 'Ad Soyad', 'Yönetici', 'Vize Başlangıç', 'Vize Bitiş', 'Vize Durumu',
   'Son 180 Gün Kullanılan', 'Kalan Gün', 'Aşım (Gün)', 'Durum', 'Düzelme (Gün)', 'Düzelme Tarihi', 'Şu An Yurtdışında'],
  ...liste.map((x) => [
    "'" + x.tc, x.ad_soyad, x.yonetici ? 'Evet' : 'Hayır',
    trTarih(x.vize_baslangic), trTarih(x.vize_bitis), vizeYazi(x),
    x.sonuc.kullanilan, x.sonuc.kalan, x.sonuc.asim, durumYazi(x).replace(' (yurtdışında)', ''),
    x.sonuc.duzelme, x.sonuc.duzelmeTarihi ? trTarih(x.sonuc.duzelmeTarihi) : '', x.sonuc.yurtdisinda ? 'Evet' : 'Hayır',
  ]),
];
const pdfHucre = (e) => String(e === null || e === undefined ? '' : e);
const excelHucre = (e) => (typeof e === 'string' || /^\d{2}\.\d{2}\.\d{4}$/.test(e)) ? 'text ' + JSON.stringify(e) : String(e);
const excelKur = (liste) => {
  const sayfa = XLSX.utils.aoa_to_sheet(TABLO(liste), { cellDates: false });
  sayfa['!cols'] = [13, 24, 9, 13, 13, 13, 13, 10, 10, 20, 12, 13, 12].map((w) => ({ wch: w }));
  if (sayfa['!ref']) {
    const aralik = XLSX.utils.decode_range(sayfa['!ref']);
    for (let sut = aralik.s.c; sut <= aralik.e.c; sut++) for (let sat = aralik.s.r + 1; sat <= aralik.e.r; sat++) {
      const adres = XLSX.utils.encode_cell({ c: sut, r: sat });
      const hucreVar = sayfa[adres];
      if (hucreVar) hucreVar.t = 's'; else sayfa[adres] = { t: 's', v: '' };
    }
  }
  return sayfa;
};
const pdfKur = (liste) => {
  const satir = liste.map((x) => '      <tr>' + [
    x.tc, x.ad_soyad, trTarih(x.vize_bitis), vizeYazi(x), x.sonuc.kullanilan,
    x.sonuc.kalan, x.sonuc.asim || '', durumYazi(x), x.sonuc.duzelme || '',
  ].map(pdfHucre).map((e) => `<td>${e}</td>`).join('') + '</tr>').join('');
  return `<html><head><meta charset="utf-8"/>
  <style>
  body{font-family:Helvetica,Arial,sans-serif;color:#0f172a}
  h1{font-size:18px;margin:0 0 4px}
  p{font-size:11px;color:#475569;margin:0 0 10px}
  table{width:100%;border-collapse:collapse;font-size:9px}
  th{background:#0f172a;color:#fff;text-align:left;padding:4px}
  td{border-bottom:1px solid #cbd5e1;padding:4px}
  </style></head><body>
  <h1>Sürücü Oturum Takibi - Sürücü Listesi</h1>
  <p>Rapor tarihi: ${trTarih(isoYap(bugunNo()))} | Sürücü sayısı: ${liste.length} | Kural: son 180 günde en fazla 90 gün</p>
  <table><thead><tr><th>TC</th><th>Ad Soyad</th><th>Vize bitiş</th><th>Vize durumu</th><th>Kullanılan</th><th>Kalan</th><th>Aşım</th><th>Durum</th><th>Düzelme</th></tr></thead>
  <tbody>${satir}</tbody></table></body></html>`;
};

function Ozet({ sonuc, vizeBitis, kisa = false }) {
  const vize = vizeBitis ? gunNo(vizeBitis) - bugunNo() : null;
  const renk = sonuc.asim > 0 ? '#b91c1c' : sonuc.bozuk ? '#b45309' : sonuc.kalan <= 15 ? '#b45309' : '#15803d';
  const vizeYazi = vize === null ? 'vize girilmemiş' : vize < 0 ? 'VİZE BİTMİŞ' : `vize ${vize} gün`;

  // Yonetici listesinde: hepsi tek satirda, ekranin yarisini kaplamaz
  if (kisa) {
    return h(View, { style: s.satirSira },
      h(Text, { style: [s.rozet, { backgroundColor: renk }] },
        sonuc.asim > 0 ? `AŞIM ${sonuc.asim}` : sonuc.bozuk ? 'DOLDU' : `KALAN ${sonuc.kalan}`),
      h(Text, { style: s.satirYazi }, `Son 180 günde ${sonuc.kullanilan}/90`),
      sonuc.bozuk && h(Text, { style: s.satirYazi, color: '#b91c1c' }, `düzelme ${sonuc.duzelme} gün`),
      sonuc.yurtdisinda && h(Text, { style: s.satirYazi }, 'yurtdışında'),
      vize !== null && vize < 0 && h(Text, { style: s.satirYazi, color: '#b91c1c' }, 'VİZE BİTMİŞ'));
  }

  return h(View, { style: [s.kart, { borderLeftWidth: 8, borderLeftColor: renk }] },
    h(Text, { style: [s.buyuk, { color: renk }] }, sonuc.asim > 0 ? 'OTURUM BOZUK' : sonuc.bozuk ? 'HAKKI DOLDU' : `${sonuc.kalan} gün kaldı`),
    h(Text, { style: s.yazi }, `Son ${PENCERE} günde kullanılan: ${sonuc.kullanilan} / ${HAK}`),
    sonuc.asim > 0 && h(Text, { style: s.kirmizi }, `${sonuc.asim} gün aşım var`),
    sonuc.bozuk
      ? h(Text, { style: s.kirmizi }, `Düzelmesine ${sonuc.duzelme} gün var (${trTarih(sonuc.duzelmeTarihi)})`)
      : h(Text, { style: s.yazi }, `Aralıksız en fazla ${sonuc.kesintisiz} gün daha kalabilir`),
    sonuc.bozuk && sonuc.yurtdisinda && h(Text, { style: s.kirmizi }, 'Şu an yurtdışında! Düzelme süresi bugün çıkarsa geçerlidir.'),
    h(Text, { style: vize !== null && vize < 0 ? s.kirmizi : s.yazi }, vizeYazi));
}

function Panel({ id, yonetici = false, geri }) {
  const [kisi, setKisi] = useState(null);
  const [seferler, setSeferler] = useState([]);
  const [abDisi, setAbDisi] = useState('');
  const [hata, setHata] = useState('');
  const [mesgul, setMesgul] = useState(false);
  const [ad, setAd] = useState('');
  const [vb, setVb] = useState('');
  const [vs, setVs] = useState('');
  const [cikis, setCikis] = useState('');
  const [donus, setDonus] = useState('');
  const [duzenlenen, setDuzenlenen] = useState(null);
  const [yeniSifre, setYeniSifre] = useState('');

  const yukle = useCallback(async () => {
    const [k, l] = await Promise.all([
      sb.from('surucular').select('*').eq('id', id).single(),
      sb.from('seferler').select('*').eq('surucu_id', id).order('cikis', { ascending: false }).limit(1000),
    ]);
    if (k.error || l.error) return setHata((k.error || l.error).message);
    setHata('');
    setKisi(k.data);
    setSeferler(l.data);
    setAd(k.data.ad_soyad);
    setVb(k.data.vize_baslangic ? trTarih(k.data.vize_baslangic) : '');
    setVs(k.data.vize_bitis ? trTarih(k.data.vize_bitis) : '');
  }, [id]);
  useEffect(() => { yukle(); }, [yukle]);

  const calistir = async (istek, mesaj) => {
    setMesgul(true);
    const { error } = await istek;
    setMesgul(false);
    if (error) { uyar(error.message, 'İşlem yapılamadı'); return false; }
    if (mesaj) uyar(mesaj, 'Tamam');
    return true;
  };
  const bilgiKaydet = async () => {
    const b = trdenIso(vb);
    const e = trdenIso(vs);
    if (ad.trim().length < 3) return uyar('İsim soy isim yazın.');
    if (!b || !e) return uyar('Vize tarihlerini GG.AA.YYYY olarak yazın.');
    if (e < b) return uyar('Vize bitişi başlangıçtan önce olamaz.');
    if (await calistir(sb.from('surucular').update({ ad_soyad: ad.trim(), vize_baslangic: b, vize_bitis: e }).eq('id', id), 'Bilgiler kaydedildi.')) await yukle();
  };
  const formuTemizle = () => { setDuzenlenen(null); setCikis(''); setAbDisi(''); setDonus(''); };
  const seferKaydet = async () => {
    const c = trdenIso(cikis);
    const d = donus ? trdenIso(donus) : null;
    const bugun = isoYap(bugunNo());
    if (!c || (donus && !d)) return uyar('Tarihleri GG.AA.YYYY olarak yazın.');
    if (c > bugun || (d && d > bugun)) return uyar('İleri tarih girilemez. Dönüşü, döndüğünüz gün yazın.');
    if (d && d < c) return uyar('Dönüş, çıkıştan önce olamaz.');
    const digerleri = seferler.filter((x) => x.id !== duzenlenen);
    if (digerleri.some((x) => !x.donus && (!d || d > x.cikis))) {
      return uyar('Dönüşü yazılmamış bir sefer var. Önce onun dönüş tarihini girin.');
    }
    if (!d && digerleri.some((x) => x.cikis > c || x.donus > c)) {
      return uyar('Bu çıkıştan sonra başka sefer var. Dönüş tarihini de yazın.');
    }
    const satir = { cikis: c, donus: d, ab_disi_gun: Number(abDisi) || 0 };
    const istek = duzenlenen
      ? sb.from('seferler').update(satir).eq('id', duzenlenen)
      : sb.from('seferler').insert({ ...satir, surucu_id: id });
    if (await calistir(istek)) { formuTemizle(); await yukle(); }
  };
  const sifreDegistir = async () => {
    if (yeniSifre.length < 6) return uyar('Şifre en az 6 karakter olmalı.');
    if (await calistir(sb.rpc('sifre_belirle', { hedef: id, yeni: yeniSifre }), `Yeni şifre: ${yeniSifre}`)) setYeniSifre('');
  };
  const hesapSil = () => sor('Hesap ve tüm sefer kayıtları kalıcı olarak silinecek.', async () => {
    if (await calistir(sb.rpc('hesap_sil', { hedef: id }))) {
      if (yonetici) geri(); else await sb.auth.signOut({ scope: 'local' });
    }
  });

  const sonuc = useMemo(() => hesapla(seferler), [seferler]);
  if (hata) return h(View, { style: s.icerik }, h(Text, { style: s.kirmizi }, hata), h(Dugme, { yazi: 'Tekrar dene', onPress: yukle }), geri && h(Dugme, { yazi: 'Geri', onPress: geri }));
  if (!kisi) return h(ActivityIndicator, { size: 'large', style: s.bekle });

  return h(ScrollView, { contentContainerStyle: s.icerik, keyboardShouldPersistTaps: 'handled' },
    geri && h(Dugme, { yazi: '← Listeye dön', renk: '#475569', onPress: geri }),
    h(Text, { style: s.baslik }, kisi.ad_soyad),
    h(Text, { style: s.yazi }, `TC: ${kisi.tc}`),
    h(Ozet, { sonuc, vizeBitis: kisi.vize_bitis }),
    h(View, { style: s.kart },
      h(Text, { style: s.altBaslik }, duzenlenen ? 'Seferi düzenle' : 'Yeni sefer'),
      h(TarihAlani, { etiket: 'Yurtdışına çıkış', deger: cikis, degistir: setCikis }),
      h(TarihAlani, { etiket: 'Türkiye\'ye dönüş (dönmediyse boş)', deger: donus, degistir: setDonus }),
      h(Alan, { etiket: 'AB dışı gün (İngiltere, Sırbistan vb.)', value: abDisi, onChangeText: (t) => setAbDisi(t.replace(/\D/g, '')), klavye: 'numeric' }),
      h(Text, { style: s.ipucu }, 'Bu seferde oturum sayılmayan gün varsa yazın. Yoksa boş bırakın.'),
      h(Dugme, { yazi: 'Seferi kaydet', onPress: seferKaydet, kapali: mesgul }),
      duzenlenen && h(Dugme, { yazi: 'Vazgeç', renk: '#475569', onPress: formuTemizle })),
    h(View, { style: s.kart },
      h(Text, { style: s.altBaslik }, `Seferler (${seferler.length})`),
      seferler.map((x) => h(View, { key: x.id, style: s.sefer },
        h(Text, { style: s.yazi }, `${trTarih(x.cikis)} → ${x.donus ? trTarih(x.donus) : 'yurtdışında'}  •  ${x.donus ? gunSayisi(x.cikis, x.donus) + ' gün' : gunSayisi(x.cikis) + ' gündür yurtdışında'}`),
        x.ab_disi_gun > 0 && h(Text, { style: s.ipucu }, `AB dışı ${x.ab_disi_gun} gün sayılmadı`),
        h(View, { style: s.sira },
          h(Text, { style: s.link, onPress: () => { setDuzenlenen(x.id); setCikis(trTarih(x.cikis)); setDonus(x.donus ? trTarih(x.donus) : ''); } }, 'Düzenle'),
          h(Text, { style: s.linkSil, onPress: () => sor('Sefer silinecek.', async () => {
            if (await calistir(sb.from('seferler').delete().eq('id', x.id))) { formuTemizle(); await yukle(); }
          }) }, 'Sil'))))),
    h(View, { style: s.kart },
      h(Text, { style: s.altBaslik }, 'Kimlik ve vize'),
      h(Alan, { etiket: 'İsim Soy isim', value: ad, onChangeText: setAd }),
      h(TarihAlani, { etiket: 'Vize başlangıç', deger: vb, degistir: setVb }),
      h(TarihAlani, { etiket: 'Vize bitiş', deger: vs, degistir: setVs }),
      h(Dugme, { yazi: 'Bilgileri kaydet', onPress: bilgiKaydet, kapali: mesgul })),
    h(View, { style: s.kart },
      h(Text, { style: s.altBaslik }, yonetici ? 'Sürücüye yeni şifre ver' : 'Şifremi değiştir'),
      h(Alan, { etiket: 'Yeni şifre', value: yeniSifre, onChangeText: setYeniSifre, autoCapitalize: 'none' }),
      h(Dugme, { yazi: 'Şifreyi değiştir', onPress: sifreDegistir, kapali: mesgul }),
      h(Dugme, { yazi: 'Hesabı sil', renk: '#b91c1c', onPress: hesapSil, kapali: mesgul })));
}

// Supabase tek istekte en fazla 1000 satir verir; hepsi sayfa sayfa cekilir.
async function hepsiniCek(sorgu) {
  const tum = [];
  for (let i = 0; ; i += 1000) {
    const { data, error } = await sorgu().order('id').range(i, i + 999);
    if (error) throw error;
    tum.push(...data);
    if (data.length < 1000) return tum;
  }
}
const FILTRELER = {
  'Tümü': () => true,
  'Bozuk': (x) => x.sonuc.asim > 0,
  'Hakkı dolan': (x) => x.sonuc.bozuk && x.sonuc.asim === 0,
  'Azalan': (x) => !x.sonuc.bozuk && x.sonuc.kalan <= 15,
  'Yurtdışında': (x) => x.sonuc.yurtdisinda,
  'Vizesi biten': (x) => x.vize_bitis && gunNo(x.vize_bitis) < bugunNo(),
};
const kucuk = (t) => t.toLocaleLowerCase('tr-TR');

function Yonetici() {
  const [liste, setListe] = useState([]);
  const [yukleniyor, setYukleniyor] = useState(true);
  const [ara, setAra] = useState('');
  const [filtre, setFiltre] = useState('Tümü');
  const [secili, setSecili] = useState(null);
  const [mesgul, setMesgul] = useState(false);

  const yukle = useCallback(async () => {
    setYukleniyor(true);
    try {
      const sinir = isoYap(bugunNo() - PENCERE);
      const [kisiler, seferler] = await Promise.all([
        hepsiniCek(() => sb.from('surucular').select('*').eq('yonetici', false)),
        hepsiniCek(() => sb.from('seferler').select('*').or(`donus.is.null,donus.gte.${sinir}`)),
      ]);
      const grup = {};
      for (const x of seferler) (grup[x.surucu_id] ||= []).push(x);
      setListe(kisiler.map((k) => ({ ...k, sonuc: hesapla(grup[k.id] || []) }))
        .sort((a, b) => a.sonuc.kalan - b.sonuc.kalan || b.sonuc.asim - a.sonuc.asim));
    } catch (e) {
      uyar(`Liste alınamadı: ${e.message}`);
    } finally {
      setYukleniyor(false);
    }
  }, []);
  useEffect(() => { yukle(); }, [yukle]);

  const disaAktar = async (tur) => {
    const icerik = liste;
    if (!icerik.length) return uyar('Aktarılacak kayıt yok.');
    setMesgul(true);
    try {
      const ad = `sofor-raporu-${isoYap(bugunNo())}`;
      let yol;
      if (tur === 'excel') {
        const kitap = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(kitap, excelKur(liste), 'Tum Soforler');
        yol = `${FileSystem.cacheDirectory}${ad}.xlsx`;
        await FileSystem.writeAsStringAsync(yol, XLSX.write(kitap, { type: 'base64', bookType: 'xlsx' }), { encoding: FileSystem.EncodingType.Base64 });
      } else {
        yol = (await Print.printToFileAsync({ html: pdfKur(icerik) })).uri;
      }
      if (!(await Sharing.isAvailableAsync())) return uyar(`Dosya oluşturuldu: ${yol}`);
      await Sharing.shareAsync(yol, {
        mimeType: tur === 'excel' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'application/pdf',
        dialogTitle: 'Raporu kaydet veya paylaş',
        UTI: tur === 'excel' ? 'com.microsoft.excel.xlsx' : 'com.adobe.pdf',
      });
    } catch (e) {
      uyar(`Rapor oluşturulamadı: ${e.message}`);
    } finally {
      setMesgul(false);
    }
  };

  if (secili) return h(Panel, { id: secili, yonetici: true, geri: () => { setSecili(null); yukle(); } });
  const gorunen = liste.filter((x) => FILTRELER[filtre](x) && (kucuk(x.ad_soyad).includes(kucuk(ara.trim())) || x.tc.includes(ara.trim())));

  return h(View, { style: s.dolu },
    h(View, { style: s.ust },
      h(TextInput, { style: s.girdi, value: ara, onChangeText: setAra, placeholder: 'İsim veya TC ara', placeholderTextColor: '#94a3b8' }),
      h(View, { style: s.sira }, Object.keys(FILTRELER).map((f) =>
        h(Pressable, { key: f, onPress: () => setFiltre(f), style: [s.cip, filtre === f && s.cipSecili] },
          h(Text, { style: filtre === f ? s.cipYaziSecili : s.yazi }, `${f} (${liste.filter(FILTRELER[f]).length})`)))),
      h(View, { style: s.sira },
        h(Dugme, { yazi: mesgul ? 'Hazırlanıyor...' : 'Excel indir', onPress: () => disaAktar('excel'), kapali: mesgul }),
        h(Dugme, { yazi: 'PDF indir', renk: '#15803d', onPress: () => disaAktar('pdf'), kapali: mesgul }))),
    h(FlatList, { data: gorunen, keyExtractor: (x) => x.id, refreshing: yukleniyor, onRefresh: yukle,
      contentContainerStyle: s.icerik, keyboardShouldPersistTaps: 'handled',
      ListEmptyComponent: yukleniyor ? null : h(Text, { style: s.yazi }, 'Kayıt yok.'),
      renderItem: ({ item }) => h(Pressable, { onPress: () => setSecili(item.id) },
        h(Text, { style: s.satirAd, numberOfLines: 1 }, item.ad_soyad),
        h(Ozet, { sonuc: item.sonuc, vizeBitis: item.vize_bitis, kisa: true }),
        h(Text, { style: s.satirTc }, `TC: ${item.tc}${item.yonetici ? '  •  yönetici' : ''}`)) }));
}

function Ana() {
  const [oturum, setOturum] = useState(undefined);
  const [ben, setBen] = useState(null);
  const [hata, setHata] = useState('');
  const uid = oturum?.user?.id;

  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setOturum(data.session)).catch(() => setOturum(null));
    const { data } = sb.auth.onAuthStateChange((_olay, yeni) => setOturum(yeni));
    return () => data.subscription.unsubscribe();
  }, []);
  const profil = useCallback(async () => {
    setBen(null);
    setHata('');
    if (!uid) return;
    const { data, error } = await sb.from('surucular').select('id, yonetici').eq('id', uid).single();
    if (error) setHata(`Bilgiler alınamadı: ${error.message}`); else setBen(data);
  }, [uid]);
  useEffect(() => { profil(); }, [profil]);

  if (oturum === undefined) return h(ActivityIndicator, { size: 'large', style: s.bekle });
  if (!oturum) return h(Giris);
  return h(View, { style: s.dolu },
    h(View, { style: s.serit },
      h(Text, { style: s.seritYazi }, ben?.yonetici ? 'Yönetici' : 'Sürücü Oturum Takibi'),
      h(Text, { style: s.seritYazi, onPress: () => sb.auth.signOut({ scope: 'local' }) }, 'Çıkış yap')),
    hata ? h(View, { style: s.icerik }, h(Text, { style: s.kirmizi }, hata), h(Dugme, { yazi: 'Tekrar dene', onPress: profil }))
      : !ben || ben.id !== uid ? h(ActivityIndicator, { size: 'large', style: s.bekle })
        : ben.yonetici ? h(Yonetici) : h(Panel, { id: ben.id }));
}

export default function App() {
  return h(SafeAreaProvider, null,
    h(SafeAreaView, { style: s.zemin },
      h(KeyboardAvoidingView, { style: s.dolu, behavior: Platform.OS === 'ios' ? 'padding' : 'height' }, h(Ana))));
}

const s = StyleSheet.create({
  zemin: { flex: 1, backgroundColor: '#f1f5f9' },
  dolu: { flex: 1 },
  bekle: { marginTop: 60 },
  icerik: { padding: 16, gap: 12, paddingBottom: 60 },
  ust: { padding: 16, paddingBottom: 0, gap: 10 },
  kart: { backgroundColor: '#fff', borderRadius: 12, padding: 16, gap: 10 },
  baslik: { fontSize: 24, fontWeight: '700', color: '#0f172a' },
  altBaslik: { fontSize: 18, fontWeight: '700', color: '#0f172a' },
  buyuk: { fontSize: 26, fontWeight: '800' },
  yazi: { fontSize: 15, color: '#334155' },
  kirmizi: { fontSize: 15, color: '#b91c1c', fontWeight: '700' },
  alan: { gap: 4 },
  etiket: { fontSize: 14, color: '#475569' },
  girdi: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 8, padding: 12, fontSize: 17, color: '#0f172a' },
  dugme: { borderRadius: 8, padding: 14, alignItems: 'center' },
  dugmeYazi: { color: '#fff', fontSize: 16, fontWeight: '700' },
  sira: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sefer: { borderTopWidth: 1, borderTopColor: '#e2e8f0', paddingTop: 10, gap: 8 },
  link: { color: '#1d4ed8', fontSize: 16, fontWeight: '600', paddingVertical: 6, paddingRight: 16 },
  linkSil: { color: '#b91c1c', fontSize: 16, fontWeight: '600', paddingVertical: 6 },
  cip: { borderRadius: 16, paddingVertical: 8, paddingHorizontal: 12, backgroundColor: '#e2e8f0' },
  cipSecili: { backgroundColor: '#1d4ed8' },
  cipYaziSecili: { fontSize: 15, color: '#fff', fontWeight: '700' },
  satir: { backgroundColor: '#fff', borderRadius: 10, paddingVertical: 10, paddingHorizontal: 12, marginBottom: 8 },
  satirAd: { fontSize: 16, fontWeight: '700', color: '#0f172a' },
  satirSira: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 },
  satirYazi: { fontSize: 13, color: '#475569' },
  satirTc: { fontSize: 12, color: '#94a3b8', marginTop: 2 },
  rozet: { color: '#fff', fontSize: 13, fontWeight: '800', borderRadius: 6, paddingVertical: 2, paddingHorizontal: 8, overflow: 'hidden' },
  serit: { flexDirection: 'row', justifyContent: 'space-between', padding: 16, backgroundColor: '#0f172a' },
  seritYazi: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
