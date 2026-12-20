import * as XLSX from 'xlsx';
import { Patient } from './types';
import {
  calcCompleteContinence,
  calcSocialContinence,
  calcTimeToContinenceDays,
  getPatientOpDate,
  getTechnique,
  normalizeAdjuvant,
  normalizeDamico,
  normalizeSurgicalMargin,
  toNumericScore
} from './protocolUtils';

export interface CodebookEntry {
  name: string;
  label: string;
  unit: string;
  codes: string;
  value: (p: Patient, idx: number) => string | number;
}

const b = (val: boolean | null | undefined): string | number =>
  val === true ? 1 : val === false ? 0 : '';

const n = (val: number | string | null | undefined): string | number => {
  const num = toNumericScore(val);
  return num === null ? '' : num;
};

const s = (val: string | null | undefined): string => (val ? String(val).trim() : '');

const codeMap = (val: string | null | undefined, map: Record<string, number>): string | number => {
  if (!val) return '';
  const key = String(val).trim();
  return key in map ? map[key] : '';
};

const EXCLUSION_CODE: Record<string, number> = {
  'Neoadjuvan tedavi': 1,
  'Pelvik RT öyküsü': 2,
  'Önceki prostat cerrahisi': 3,
  'Salvage RP': 4,
  'Preop inkontinans': 5,
  'Nörojenik mesane': 6,
  'Açığa geçiş': 7,
  '3. ay verisi yok': 8,
  'Diğer': 9
};

const MRI_LOC_CODE: Record<string, number> = {
  Anterior: 1,
  Posterior: 2,
  Apeks: 3,
  Çoklu: 4,
  'Lezyon yok': 0
};
const CT_CODE: Record<string, number> = {
  cT1c: 1,
  cT2a: 2,
  cT2b: 3,
  cT2c: 4,
  cT3a: 5,
  cT3b: 6
};
const DAMICO_CODE: Record<string, number> = { 'Düşük': 1, Orta: 2, 'Yüksek': 3 };
const PT_CODE: Record<string, number> = { pT2: 1, pT3a: 2, pT3b: 3, pT4: 4 };
const PN_CODE: Record<string, number> = { pN0: 0, pN1: 1, pNx: 9 };
const ADJ_CODE: Record<string, number> = { Yok: 0, RT: 1, ADT: 2, 'RT+ADT': 3 };

const hasPsmLoc = (p: Patient, loc: string): string | number => {
  if (!Array.isArray(p.psm_locations) || p.psm_locations.length === 0) {
    return normalizeSurgicalMargin(p.surgical_margin) === 'Negatif' ? 0 : '';
  }
  return p.psm_locations.includes(loc as any) ? 1 : 0;
};

const IDENTITY_COLUMNS: CodebookEntry[] = [
  { name: 'patient_name', label: 'Hasta Adı Soyadı', unit: '-', codes: 'Metin (kimlikli)', value: p => s(p.patient_name) },
  { name: 'protocol', label: 'Protokol No', unit: '-', codes: 'Metin (kimlikli)', value: p => s(p.protocol) },
  { name: 'phone', label: 'Telefon No', unit: '-', codes: 'Metin (kimlikli)', value: p => s(p.phone) }
];

const PROTOCOL_COLUMNS: CodebookEntry[] = [
  // Çalışma bilgileri
  { name: 'study_id', label: 'Çalışma Kodu (Study ID)', unit: '-', codes: 'Benzersiz kod', value: (p, i) => s(p.study_id) || `RARP-${String(i + 1).padStart(3, '0')}` },
  { name: 'data_period', label: 'Veri Dönemi', unit: '-', codes: '0=Retrospektif, 1=Prospektif', value: p => p.data_period === 'Prospektif' ? 1 : p.data_period === 'Retrospektif' ? 0 : '' },
  { name: 'consent_date', label: 'Onam Tarihi', unit: 'YYYY-AA-GG', codes: 'Tarih', value: p => s(p.consent_date) },
  { name: 'technique', label: 'Cerrahi Teknik', unit: '-', codes: '0=STANDART, 1=HOOD', value: p => getTechnique(p) === 'HOOD' ? 1 : 0 },
  { name: 'surgeon', label: 'Cerrah', unit: '-', codes: 'Metin (varsayılan FK)', value: p => s(p.surgeon) || 'FK' },
  { name: 'op_date', label: 'Ameliyat Tarihi', unit: 'YYYY-AA-GG', codes: 'Tarih', value: p => s(getPatientOpDate(p)) },
  { name: 'included', label: 'Çalışmaya Dahil Mi?', unit: '-', codes: '0=Hayır (Dışlandı), 1=Evet (Dahil)', value: p => p.included === false ? 0 : 1 },
  { name: 'excl_reason', label: 'Dışlama Nedeni', unit: '-', codes: '1=Neoadjuvan tedavi, 2=Pelvik RT, 3=Önceki prostat cer., 4=Salvage RP, 5=Preop inkontinans, 6=Nörojenik mesane, 7=Açığa geçiş, 8=3. ay verisi yok, 9=Diğer', value: p => codeMap(p.exclusion_reason, EXCLUSION_CODE) },

  // Preoperatif
  { name: 'age', label: 'Yaş (yıl)', unit: 'yıl', codes: 'Sayısal', value: p => n(p.age) },
  { name: 'bmi', label: 'VKİ (kg/m²)', unit: 'kg/m²', codes: 'Sayısal', value: p => n(p.bmi) },
  { name: 'com_dm', label: 'Diyabet (DM)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.comorbidity_dm) },
  { name: 'com_ht', label: 'Hipertansiyon (HT)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.comorbidity_ht) },
  { name: 'com_kah', label: 'Koroner Arter Hastalığı (KAH)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.comorbidity_cad) },
  { name: 'psa_preop', label: 'Preop PSA (ng/mL)', unit: 'ng/mL', codes: 'Sayısal', value: p => n(p.psa_preop) },
  { name: 'prost_vol', label: 'Prostat Hacmi (cc)', unit: 'cc', codes: 'Sayısal', value: p => n(p.prostate_volume) },
  { name: 'pirads', label: 'PI-RADS Skoru', unit: 'puan', codes: '1–5', value: p => n(p.pirads) },
  { name: 'mri_loc', label: 'MR Lezyon Lokalizasyonu', unit: '-', codes: '0=Lezyon yok, 1=Anterior, 2=Posterior, 3=Apeks, 4=Çoklu', value: p => codeMap(p.mri_lesion_location, MRI_LOC_CODE) },
  { name: 'ct_stage', label: 'Klinik T Evresi', unit: '-', codes: '1=cT1c, 2=cT2a, 3=cT2b, 4=cT2c, 5=cT3a, 6=cT3b', value: p => codeMap(p.clinical_t_stage, CT_CODE) },
  { name: 'bx_isup', label: 'Biyopsi ISUP Grade', unit: '-', codes: '1–5', value: p => n(p.biopsy_isup) },
  { name: 'damico', label: "D'Amico Risk Grubu", unit: '-', codes: '1=Düşük, 2=Orta, 3=Yüksek', value: p => codeMap(normalizeDamico(p.damico), DAMICO_CODE) },
  { name: 'cont_preop', label: 'Preop Kontinans', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.preop_continence) },
  { name: 'ipss_preop', label: 'Preop IPSS', unit: 'puan', codes: '0–35', value: p => n(p.ipss_preop) },
  { name: 'iief_preop', label: 'Preop IIEF-5', unit: 'puan', codes: '5–25', value: p => n(p.iief_preop) },

  // İntraoperatif
  { name: 'console_min', label: 'Konsol Süresi (dk)', unit: 'dk', codes: 'Sayısal', value: p => n(p.console_time) },
  { name: 'ebl_ml', label: 'Tahmini Kan Kaybı (mL)', unit: 'mL', codes: 'Sayısal', value: p => n(p.blood_loss) },
  { name: 'transfusion', label: 'Transfüzyon', unit: '-', codes: '0=Hayır, 1=Evet', value: p => p.transfusion === 1 ? 1 : p.transfusion === 0 ? 0 : '' },
  { name: 'lnd', label: 'Lenf Nodu Diseksiyonu (LND)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => p.lnd === 1 ? 1 : p.lnd === 0 ? 0 : '' },
  { name: 'intraop_comp', label: 'İntraoperatif Komplikasyon', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.intraop_complication) },
  { name: 'conversion', label: 'Açığa Geçiş', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.conversion_to_open) },

  // Postoperatif
  { name: 'los_days', label: 'Yatış Süresi (gün)', unit: 'gün', codes: 'Sayısal', value: p => n(p.hospital_stay_days) },
  { name: 'cath_days', label: 'Kateter Süresi (gün)', unit: 'gün', codes: 'Sayısal', value: p => n(p.catheter_duration_days) },
  { name: 'drain_days', label: 'Dren Süresi (gün)', unit: 'gün', codes: 'Sayısal', value: p => n(p.drain_duration_days) },
  { name: 'anast_leak', label: 'Anastomoz Kaçağı', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.anastomotic_leak) },
  { name: 'anast_stric', label: 'Anastomoz Darlığı', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.anastomotic_stricture) },

  // Patoloji
  { name: 'pt_stage', label: 'Patolojik T Evresi (pT)', unit: '-', codes: '1=pT2, 2=pT3a, 3=pT3b, 4=pT4', value: p => codeMap(p.pt_stage, PT_CODE) },
  { name: 'path_isup', label: 'Patolojik ISUP Grade', unit: '-', codes: '1–5', value: p => n(p.pathology_isup) },
  { name: 'psm', label: 'Cerrahi Sınır (PSM)', unit: '-', codes: '0=Negatif, 1=Pozitif', value: p => {
    const m = normalizeSurgicalMargin(p.surgical_margin);
    return m === 'Pozitif' ? 1 : m === 'Negatif' ? 0 : '';
  }},
  { name: 'psm_apeks', label: 'Pozitif Sınır: Apeks', unit: '-', codes: '0=Hayır, 1=Evet', value: p => hasPsmLoc(p, 'Apeks') },
  { name: 'psm_anterior', label: 'Pozitif Sınır: Anterior', unit: '-', codes: '0=Hayır, 1=Evet', value: p => hasPsmLoc(p, 'Anterior') },
  { name: 'psm_posterior', label: 'Pozitif Sınır: Posterior', unit: '-', codes: '0=Hayır, 1=Evet', value: p => hasPsmLoc(p, 'Posterior') },
  { name: 'psm_lateral', label: 'Pozitif Sınır: Lateral', unit: '-', codes: '0=Hayır, 1=Evet', value: p => hasPsmLoc(p, 'Lateral') },
  { name: 'psm_baz', label: 'Pozitif Sınır: Baz/Mesane Boynu', unit: '-', codes: '0=Hayır, 1=Evet', value: p => hasPsmLoc(p, 'Baz/Mesane boynu') },
  { name: 'epe', label: 'Ekstraprostatik Yayılım (EPE)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.extraprostatic_extension) },
  { name: 'svi', label: 'Seminal Vezikül İnvazyonu (SVI)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.seminal_vesicle_invasion) },
  { name: 'pn_stage', label: 'Patolojik N Evresi (pN)', unit: '-', codes: '0=pN0, 1=pN1, 9=pNx', value: p => codeMap(p.pn_stage, PN_CODE) },
  { name: 'ln_removed', label: 'Çıkarılan Lenf Nodu Sayısı', unit: 'adet', codes: 'Sayısal', value: p => n(p.lymph_nodes_removed) },

  // Kateter viziti
  { name: 'date_cath', label: 'Kateter Vizit Tarihi', unit: 'YYYY-AA-GG', codes: 'Tarih', value: p => s(p.visit_date_cath) },
  { name: 'pad_cath', label: 'Kateter Çekimi Günlük Ped', unit: 'ped/gün', codes: '0–10', value: p => n(p.pad_cath) },
  { name: 'cont0_cath', label: 'Kateter Çekimi Tam Kontinans (0 ped)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(calcCompleteContinence(p.pad_cath)) },
  { name: 'conts_cath', label: 'Kateter Çekimi Sosyal Kontinans (0–1 ped)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(calcSocialContinence(p.pad_cath)) },

  // 3. ay viziti
  { name: 'date_3m', label: '3. Ay Vizit Tarihi', unit: 'YYYY-AA-GG', codes: 'Tarih', value: p => s(p.visit_date_3m) },
  { name: 'pad_3m', label: '3. Ay Günlük Ped (Birincil)', unit: 'ped/gün', codes: '0–10', value: p => n(p.pad_3m) },
  { name: 'cont0_3m', label: '3. Ay Tam Kontinans (0 ped — Birincil)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(calcCompleteContinence(p.pad_3m)) },
  { name: 'conts_3m', label: '3. Ay Sosyal Kontinans (0–1 ped)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(calcSocialContinence(p.pad_3m)) },
  { name: 'iciq_3m', label: '3. Ay ICIQ-SF', unit: 'puan', codes: '0–21', value: p => n(p.iciq_3m) },
  { name: 'ipss_3m', label: '3. Ay IPSS', unit: 'puan', codes: '0–35', value: p => n(p.ipss_3m) },
  { name: 'iief_3m', label: '3. Ay IIEF-5', unit: 'puan', codes: '5–25', value: p => n(p.iief_3m) },
  { name: 'pde5_3m', label: '3. Ay PDE5 İnhibitörü', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.pde5_3m) },
  { name: 'psa_3m', label: '3. Ay PSA (ng/mL)', unit: 'ng/mL', codes: 'Sayısal', value: p => n(p.psa_3m) },

  // 6. ay viziti
  { name: 'date_6m', label: '6. Ay Vizit Tarihi', unit: 'YYYY-AA-GG', codes: 'Tarih', value: p => s(p.visit_date_6m) },
  { name: 'pad_6m', label: '6. Ay Günlük Ped', unit: 'ped/gün', codes: '0–10', value: p => n(p.pad_6m) },
  { name: 'cont0_6m', label: '6. Ay Tam Kontinans (0 ped)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(calcCompleteContinence(p.pad_6m)) },
  { name: 'conts_6m', label: '6. Ay Sosyal Kontinans (0–1 ped)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(calcSocialContinence(p.pad_6m)) },
  { name: 'iciq_6m', label: '6. Ay ICIQ-SF', unit: 'puan', codes: '0–21', value: p => n(p.iciq_6m) },
  { name: 'ipss_6m', label: '6. Ay IPSS', unit: 'puan', codes: '0–35', value: p => n(p.ipss_6m) },
  { name: 'iief_6m', label: '6. Ay IIEF-5', unit: 'puan', codes: '5–25', value: p => n(p.iief_6m) },
  { name: 'pde5_6m', label: '6. Ay PDE5 İnhibitörü', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.pde5_6m) },
  { name: 'psa_6m', label: '6. Ay PSA (ng/mL)', unit: 'ng/mL', codes: 'Sayısal', value: p => n(p.psa_6m) },

  // 12. ay viziti
  { name: 'date_12m', label: '12. Ay Vizit Tarihi', unit: 'YYYY-AA-GG', codes: 'Tarih', value: p => s(p.visit_date_12m) },
  { name: 'pad_12m', label: '12. Ay Günlük Ped', unit: 'ped/gün', codes: '0–10', value: p => n(p.pad_12m) },
  { name: 'cont0_12m', label: '12. Ay Tam Kontinans (0 ped)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(calcCompleteContinence(p.pad_12m)) },
  { name: 'conts_12m', label: '12. Ay Sosyal Kontinans (0–1 ped)', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(calcSocialContinence(p.pad_12m)) },
  { name: 'iciq_12m', label: '12. Ay ICIQ-SF', unit: 'puan', codes: '0–21', value: p => n(p.iciq_12m) },
  { name: 'ipss_12m', label: '12. Ay IPSS', unit: 'puan', codes: '0–35', value: p => n(p.ipss_12m) },
  { name: 'iief_12m', label: '12. Ay IIEF-5', unit: 'puan', codes: '5–25', value: p => n(p.iief_12m) },
  { name: 'pde5_12m', label: '12. Ay PDE5 İnhibitörü', unit: '-', codes: '0=Hayır, 1=Evet', value: p => b(p.pde5_12m) },
  { name: 'psa_12m', label: '12. Ay PSA (ng/mL)', unit: 'ng/mL', codes: 'Sayısal', value: p => n(p.psa_12m) },

  // Kontinansa ulaşma süresi
  { name: 'first_dry_date', label: 'İlk Kuru Tarih (0 ped)', unit: 'YYYY-AA-GG', codes: 'Tarih', value: p => s(p.first_dry_date) },
  { name: 'days_to_dry', label: 'Kontinansa Ulaşma Süresi (gün)', unit: 'gün', codes: 'Sayısal (otomatik)', value: p => calcTimeToContinenceDays(getPatientOpDate(p), p.first_dry_date) ?? '' },

  // Onkolojik takip
  { name: 'adj_tx', label: 'Adjuvan / Kurtarma Tedavisi', unit: '-', codes: '0=Yok, 1=RT, 2=ADT, 3=RT+ADT', value: p => codeMap(normalizeAdjuvant(p.adjuvant_treatment), ADJ_CODE) },
  { name: 'bcr', label: 'Biyokimyasal Nüks (BCR)', unit: '-', codes: '0=Hayır, 1=Evet (PSA >0,2 doğrulanmış)', value: p => b(p.bcr) },
  { name: 'bcr_date', label: 'BCR Tarihi', unit: 'YYYY-AA-GG', codes: 'Tarih', value: p => s(p.bcr_date) },
  { name: 'last_fu_date', label: 'Son Takip Tarihi', unit: 'YYYY-AA-GG', codes: 'Tarih', value: p => s(p.last_followup_date) }
];

function getColumns(includeIdentity: boolean): CodebookEntry[] {
  return includeIdentity
    ? [...PROTOCOL_COLUMNS.slice(0, 1), ...IDENTITY_COLUMNS, ...PROTOCOL_COLUMNS.slice(1)]
    : PROTOCOL_COLUMNS;
}

function autoColWidths(rows: (string | number)[][], minW = 12, maxW = 42) {
  if (rows.length === 0) return [];
  const colCount = rows[0].length;
  const widths: { wch: number }[] = [];
  for (let c = 0; c < colCount; c++) {
    let best = minW;
    for (let r = 0; r < rows.length; r++) {
      const len = String(rows[r][c] ?? '').length + 2;
      if (len > best) best = len;
    }
    widths.push({ wch: Math.min(best, maxW) });
  }
  return widths;
}

/**
 * Excel (.xlsx) çıktısı:
 * - Sayfa 1 ("Veri"): Anlaşılır Türkçe sütun başlıkları, her satır bir hasta, boş/birleştirilmiş hücre yok.
 * - Sayfa 2 ("KodKitabi"): Türkçe başlık, kısa SPSS değişken adı, birim ve sayısal kod açıklamaları.
 * Varsayılan olarak kimliksizdir (yalnızca study_id).
 */
export function exportToExcel(patients: Patient[], includeIdentity = false) {
  const cols = getColumns(includeIdentity);
  const wb = XLSX.utils.book_new();

  const dataRows: (string | number)[][] = [
    cols.map(c => c.label),
    ...patients.map((p, idx) => cols.map(c => c.value(p, idx)))
  ];
  const wsData = XLSX.utils.aoa_to_sheet(dataRows);
  wsData['!cols'] = autoColWidths(dataRows, 14, 38);
  XLSX.utils.book_append_sheet(wb, wsData, 'Veri');

  const codebookRows: string[][] = [
    ['Türkçe Başlık', 'SPSS Değişken Adı', 'Birim', 'Kodlar'],
    ...cols.map(c => [c.label, c.name, c.unit, c.codes])
  ];
  const wsCodebook = XLSX.utils.aoa_to_sheet(codebookRows);
  wsCodebook['!cols'] = autoColWidths(codebookRows, 16, 65);
  XLSX.utils.book_append_sheet(wb, wsCodebook, 'KodKitabi');

  const dateStr = new Date().toISOString().split('T')[0];
  const tag = includeIdentity ? 'KIMLIKLI' : 'KIMLIKSIZ';
  XLSX.writeFile(wb, `RARP_EXCEL_${tag}_${dateStr}.xlsx`);
}

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * SPSS'e uygun UTF-8 BOM CSV çıktısı (kısa ASCII değişken adlarıyla).
 * Varsayılan olarak kimliksizdir (yalnızca study_id).
 */
export function exportToCSV(patients: Patient[], includeIdentity = false) {
  const cols = getColumns(includeIdentity);
  const lines = [
    cols.map(c => escapeCsvCell(c.name)).join(','),
    ...patients.map((p, idx) => cols.map(c => escapeCsvCell(c.value(p, idx))).join(','))
  ];
  const csv = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const dateStr = new Date().toISOString().split('T')[0];
  const tag = includeIdentity ? 'KIMLIKLI' : 'KIMLIKSIZ';
  a.href = url;
  a.download = `RARP_SPSS_${tag}_${dateStr}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
