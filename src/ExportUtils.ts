import * as XLSX from 'xlsx';
import { Patient } from './types';
import {
  calcBMI,
  calcCatheterDuration,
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

const ASA_CODE: Record<string, number> = { I: 1, II: 2, III: 3, IV: 4 };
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
const NS_CODE: Record<string, number> = {
  Yok: 0,
  Bilateral: 1,
  'Unilateral sağ': 2,
  'Unilateral sol': 3
};
const CD_CODE: Record<string, number> = {
  Yok: 0,
  I: 1,
  II: 2,
  IIIa: 3,
  IIIb: 4,
  IVa: 5,
  IVb: 6,
  V: 7
};
const PT_CODE: Record<string, number> = { pT2: 1, pT3a: 2, pT3b: 3, pT4: 4 };
const PN_CODE: Record<string, number> = { pN0: 0, pN1: 1, pNx: 9 };
const MODE_CODE: Record<string, number> = { Poliklinik: 1, Telefon: 2 };
const ADJ_CODE: Record<string, number> = { Yok: 0, RT: 1, ADT: 2, 'RT+ADT': 3 };

const hasPsmLoc = (p: Patient, loc: string): string | number => {
  if (!Array.isArray(p.psm_locations) || p.psm_locations.length === 0) {
    return normalizeSurgicalMargin(p.surgical_margin) === 'Negatif' ? 0 : '';
  }
  return p.psm_locations.includes(loc as any) ? 1 : 0;
};

const IDENTITY_COLUMNS: CodebookEntry[] = [
  { name: 'patient_name', label: 'Hasta adi soyadi (kimlikli)', unit: '-', codes: 'Metin', value: p => s(p.patient_name) },
  { name: 'protocol', label: 'Hastane protokol no (kimlikli)', unit: '-', codes: 'Metin', value: p => s(p.protocol) },
  { name: 'phone', label: 'Telefon no (kimlikli)', unit: '-', codes: 'Metin', value: p => s(p.phone) }
];

const PROTOCOL_COLUMNS: CodebookEntry[] = [
  // Çalışma bilgileri
  { name: 'study_id', label: 'Calisma hasta kodu', unit: '-', codes: 'Benzersiz kod', value: (p, i) => s(p.study_id) || `RARP-${String(i + 1).padStart(3, '0')}` },
  { name: 'data_period', label: 'Veri toplama donemi', unit: '-', codes: '0=Retrospektif, 1=Prospektif', value: p => p.data_period === 'Prospektif' ? 1 : p.data_period === 'Retrospektif' ? 0 : '' },
  { name: 'consent_date', label: 'Onam tarihi', unit: 'YYYY-MM-DD', codes: 'Tarih', value: p => s(p.consent_date) },
  { name: 'technique', label: 'Cerrahi teknik', unit: '-', codes: '0=STANDART, 1=HOOD', value: p => getTechnique(p) === 'HOOD' ? 1 : 0 },
  { name: 'surgeon', label: 'Cerrah', unit: '-', codes: 'Metin (varsayilan FK)', value: p => s(p.surgeon) || 'FK' },
  { name: 'op_date', label: 'Ameliyat tarihi', unit: 'YYYY-MM-DD', codes: 'Tarih', value: p => s(getPatientOpDate(p)) },
  { name: 'included', label: 'Calismaya dahil durumu', unit: '-', codes: '0=Hayir (Dislandi), 1=Evet (Dahil)', value: p => p.included === false ? 0 : 1 },
  { name: 'excl_reason', label: 'Dislama nedeni', unit: '-', codes: '1=Neoadjuvan, 2=Pelvik RT, 3=Onceki prostat cer., 4=Salvage RP, 5=Preop inkont., 6=Norojenik mesane, 7=Aciga gecis, 8=3.ay veri yok, 9=Diger', value: p => codeMap(p.exclusion_reason, EXCLUSION_CODE) },

  // Preoperatif
  { name: 'age', label: 'Yas', unit: 'yil', codes: 'Sayisal', value: p => n(p.age) },
  { name: 'height_cm', label: 'Boy', unit: 'cm', codes: 'Sayisal', value: p => n(p.height_cm) },
  { name: 'weight_kg', label: 'Kilo', unit: 'kg', codes: 'Sayisal', value: p => n(p.weight_kg) },
  { name: 'bmi', label: 'Vucut kitle indeksi', unit: 'kg/m2', codes: 'Sayisal (otomatik)', value: p => calcBMI(p.height_cm, p.weight_kg) ?? n(p.bmi) },
  { name: 'asa', label: 'ASA skoru', unit: '-', codes: '1=I, 2=II, 3=III, 4=IV', value: p => codeMap(p.asa_score, ASA_CODE) },
  { name: 'com_dm', label: 'Diyabet (DM)', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.comorbidity_dm) },
  { name: 'com_ht', label: 'Hipertansiyon (HT)', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.comorbidity_ht) },
  { name: 'com_kah', label: 'Koroner arter hastaligi (KAH)', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.comorbidity_cad) },
  { name: 'psa_preop', label: 'Preop PSA', unit: 'ng/mL', codes: 'Sayisal', value: p => n(p.psa_preop) },
  { name: 'prost_vol', label: 'Prostat hacmi', unit: 'cc', codes: 'Sayisal', value: p => n(p.prostate_volume) },
  { name: 'pirads', label: 'PI-RADS skoru', unit: 'puan', codes: '1-5', value: p => n(p.pirads) },
  { name: 'mri_loc', label: 'MR lezyon lokalizasyonu', unit: '-', codes: '0=Lezyon yok, 1=Anterior, 2=Posterior, 3=Apeks, 4=Coklu', value: p => codeMap(p.mri_lesion_location, MRI_LOC_CODE) },
  { name: 'ct_stage', label: 'Klinik T evresi', unit: '-', codes: '1=cT1c, 2=cT2a, 3=cT2b, 4=cT2c, 5=cT3a, 6=cT3b', value: p => codeMap(p.clinical_t_stage, CT_CODE) },
  { name: 'bx_isup', label: 'Biyopsi ISUP grade', unit: '-', codes: '1-5', value: p => n(p.biopsy_isup) },
  { name: 'damico', label: 'D Amico risk grubu', unit: '-', codes: '1=Dusuk, 2=Orta, 3=Yuksek', value: p => codeMap(normalizeDamico(p.damico), DAMICO_CODE) },
  { name: 'cont_preop', label: 'Preop kontinans', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.preop_continence) },
  { name: 'ipss_preop', label: 'Preop IPSS', unit: 'puan', codes: '0-35', value: p => n(p.ipss_preop) },
  { name: 'iief_preop', label: 'Preop IIEF-5', unit: 'puan', codes: '5-25', value: p => n(p.iief_preop) },

  // İntraoperatif
  { name: 'console_min', label: 'Konsol suresi', unit: 'dk', codes: 'Sayisal', value: p => n(p.console_time) },
  { name: 'ebl_ml', label: 'Tahmini kan kaybi', unit: 'mL', codes: 'Sayisal', value: p => n(p.blood_loss) },
  { name: 'transfusion', label: 'Transfuzyon', unit: '-', codes: '0=Hayir, 1=Evet', value: p => p.transfusion === 1 ? 1 : p.transfusion === 0 ? 0 : '' },
  { name: 'nerve_spar', label: 'Sinir koruma', unit: '-', codes: '0=Yok, 1=Bilateral, 2=Unilateral sag, 3=Unilateral sol', value: p => codeMap(p.nerve_sparing, NS_CODE) },
  { name: 'bn_spar', label: 'Mesane boynu koruma', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.bladder_neck_sparing) },
  { name: 'lnd', label: 'Lenf nodu diseksiyonu', unit: '-', codes: '0=Hayir, 1=Evet', value: p => p.lnd === 1 ? 1 : p.lnd === 0 ? 0 : '' },
  { name: 'intraop_comp', label: 'Intraoperatif komplikasyon', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.intraop_complication) },
  { name: 'conversion', label: 'Aciga gecis', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.conversion_to_open) },

  // Postoperatif
  { name: 'los_days', label: 'Yatis suresi', unit: 'gun', codes: 'Sayisal', value: p => n(p.hospital_stay_days) },
  { name: 'cath_rem_date', label: 'Kateter cekim tarihi', unit: 'YYYY-MM-DD', codes: 'Tarih', value: p => s(p.catheter_removal_date) },
  { name: 'cath_days', label: 'Kateter suresi', unit: 'gun', codes: 'Sayisal (otomatik)', value: p => calcCatheterDuration(getPatientOpDate(p), p.catheter_removal_date) ?? n(p.catheter_duration_days) },
  { name: 'drain_days', label: 'Dren suresi', unit: 'gun', codes: 'Sayisal', value: p => n(p.drain_duration_days) },
  { name: 'postop_comp', label: 'Postop komplikasyon', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.postop_complication) },
  { name: 'clavien', label: 'Clavien-Dindo derecesi', unit: '-', codes: '0=Yok, 1=I, 2=II, 3=IIIa, 4=IIIb, 5=IVa, 6=IVb, 7=V', value: p => codeMap(p.clavien_dindo, CD_CODE) },
  { name: 'anast_leak', label: 'Anastomoz kacagi', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.anastomotic_leak) },
  { name: 'anast_stric', label: 'Anastomoz darligi', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.anastomotic_stricture) },

  // Patoloji
  { name: 'pt_stage', label: 'Patolojik T evresi', unit: '-', codes: '1=pT2, 2=pT3a, 3=pT3b, 4=pT4', value: p => codeMap(p.pt_stage, PT_CODE) },
  { name: 'path_isup', label: 'Patolojik ISUP grade', unit: '-', codes: '1-5', value: p => n(p.pathology_isup) },
  { name: 'psm', label: 'Cerrahi sinir pozitifligi', unit: '-', codes: '0=Negatif, 1=Pozitif', value: p => {
    const m = normalizeSurgicalMargin(p.surgical_margin);
    return m === 'Pozitif' ? 1 : m === 'Negatif' ? 0 : '';
  }},
  { name: 'psm_apeks', label: 'PSM lokalizasyon: Apeks', unit: '-', codes: '0=Hayir, 1=Evet', value: p => hasPsmLoc(p, 'Apeks') },
  { name: 'psm_anterior', label: 'PSM lokalizasyon: Anterior', unit: '-', codes: '0=Hayir, 1=Evet', value: p => hasPsmLoc(p, 'Anterior') },
  { name: 'psm_posterior', label: 'PSM lokalizasyon: Posterior', unit: '-', codes: '0=Hayir, 1=Evet', value: p => hasPsmLoc(p, 'Posterior') },
  { name: 'psm_lateral', label: 'PSM lokalizasyon: Lateral', unit: '-', codes: '0=Hayir, 1=Evet', value: p => hasPsmLoc(p, 'Lateral') },
  { name: 'psm_baz', label: 'PSM lokalizasyon: Baz/Mesane boynu', unit: '-', codes: '0=Hayir, 1=Evet', value: p => hasPsmLoc(p, 'Baz/Mesane boynu') },
  { name: 'epe', label: 'Ekstraprostatik yayilim (EPE)', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.extraprostatic_extension) },
  { name: 'svi', label: 'Seminal vezikul invazyonu (SVI)', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.seminal_vesicle_invasion) },
  { name: 'pn_stage', label: 'Patolojik N evresi', unit: '-', codes: '0=pN0, 1=pN1, 9=pNx', value: p => codeMap(p.pn_stage, PN_CODE) },
  { name: 'ln_removed', label: 'Cikarilan lenf nodu sayisi', unit: 'adet', codes: 'Sayisal', value: p => n(p.lymph_nodes_removed) },

  // Kateter viziti
  { name: 'date_cath', label: 'Kateter vizit tarihi', unit: 'YYYY-MM-DD', codes: 'Tarih', value: p => s(p.visit_date_cath) },
  { name: 'pad_cath', label: 'Kateter cekimi gunluk ped', unit: 'ped/gun', codes: '0-10', value: p => n(p.pad_cath) },
  { name: 'cont0_cath', label: 'Kateter cekimi tam kontinans', unit: '-', codes: '0=Hayir, 1=Evet (0 ped)', value: p => b(calcCompleteContinence(p.pad_cath)) },
  { name: 'conts_cath', label: 'Kateter cekimi sosyal kontinans', unit: '-', codes: '0=Hayir, 1=Evet (0-1 ped)', value: p => b(calcSocialContinence(p.pad_cath)) },

  // 3. ay viziti
  { name: 'date_3m', label: '3. ay vizit tarihi', unit: 'YYYY-MM-DD', codes: 'Tarih', value: p => s(p.visit_date_3m) },
  { name: 'mode_3m', label: '3. ay degerlendirme sekli', unit: '-', codes: '1=Poliklinik, 2=Telefon', value: p => codeMap(p.visit_mode_3m, MODE_CODE) },
  { name: 'pad_3m', label: '3. ay gunluk ped (birincil)', unit: 'ped/gun', codes: '0-10', value: p => n(p.pad_3m) },
  { name: 'cont0_3m', label: '3. ay tam kontinans (birincil)', unit: '-', codes: '0=Hayir, 1=Evet (0 ped)', value: p => b(calcCompleteContinence(p.pad_3m)) },
  { name: 'conts_3m', label: '3. ay sosyal kontinans', unit: '-', codes: '0=Hayir, 1=Evet (0-1 ped)', value: p => b(calcSocialContinence(p.pad_3m)) },
  { name: 'iciq_3m', label: '3. ay ICIQ-SF skoru', unit: 'puan', codes: '0-21', value: p => n(p.iciq_3m) },
  { name: 'ipss_3m', label: '3. ay IPSS skoru', unit: 'puan', codes: '0-35', value: p => n(p.ipss_3m) },
  { name: 'iief_3m', label: '3. ay IIEF-5 skoru', unit: 'puan', codes: '5-25', value: p => n(p.iief_3m) },
  { name: 'pde5_3m', label: '3. ay PDE5 inhibitoru', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.pde5_3m) },
  { name: 'psa_3m', label: '3. ay PSA', unit: 'ng/mL', codes: 'Sayisal', value: p => n(p.psa_3m) },

  // 6. ay viziti
  { name: 'date_6m', label: '6. ay vizit tarihi', unit: 'YYYY-MM-DD', codes: 'Tarih', value: p => s(p.visit_date_6m) },
  { name: 'mode_6m', label: '6. ay degerlendirme sekli', unit: '-', codes: '1=Poliklinik, 2=Telefon', value: p => codeMap(p.visit_mode_6m, MODE_CODE) },
  { name: 'pad_6m', label: '6. ay gunluk ped', unit: 'ped/gun', codes: '0-10', value: p => n(p.pad_6m) },
  { name: 'cont0_6m', label: '6. ay tam kontinans', unit: '-', codes: '0=Hayir, 1=Evet (0 ped)', value: p => b(calcCompleteContinence(p.pad_6m)) },
  { name: 'conts_6m', label: '6. ay sosyal kontinans', unit: '-', codes: '0=Hayir, 1=Evet (0-1 ped)', value: p => b(calcSocialContinence(p.pad_6m)) },
  { name: 'iciq_6m', label: '6. ay ICIQ-SF skoru', unit: 'puan', codes: '0-21', value: p => n(p.iciq_6m) },
  { name: 'ipss_6m', label: '6. ay IPSS skoru', unit: 'puan', codes: '0-35', value: p => n(p.ipss_6m) },
  { name: 'iief_6m', label: '6. ay IIEF-5 skoru', unit: 'puan', codes: '5-25', value: p => n(p.iief_6m) },
  { name: 'pde5_6m', label: '6. ay PDE5 inhibitoru', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.pde5_6m) },
  { name: 'psa_6m', label: '6. ay PSA', unit: 'ng/mL', codes: 'Sayisal', value: p => n(p.psa_6m) },

  // 12. ay viziti
  { name: 'date_12m', label: '12. ay vizit tarihi', unit: 'YYYY-MM-DD', codes: 'Tarih', value: p => s(p.visit_date_12m) },
  { name: 'mode_12m', label: '12. ay degerlendirme sekli', unit: '-', codes: '1=Poliklinik, 2=Telefon', value: p => codeMap(p.visit_mode_12m, MODE_CODE) },
  { name: 'pad_12m', label: '12. ay gunluk ped', unit: 'ped/gun', codes: '0-10', value: p => n(p.pad_12m) },
  { name: 'cont0_12m', label: '12. ay tam kontinans', unit: '-', codes: '0=Hayir, 1=Evet (0 ped)', value: p => b(calcCompleteContinence(p.pad_12m)) },
  { name: 'conts_12m', label: '12. ay sosyal kontinans', unit: '-', codes: '0=Hayir, 1=Evet (0-1 ped)', value: p => b(calcSocialContinence(p.pad_12m)) },
  { name: 'iciq_12m', label: '12. ay ICIQ-SF skoru', unit: 'puan', codes: '0-21', value: p => n(p.iciq_12m) },
  { name: 'ipss_12m', label: '12. ay IPSS skoru', unit: 'puan', codes: '0-35', value: p => n(p.ipss_12m) },
  { name: 'iief_12m', label: '12. ay IIEF-5 skoru', unit: 'puan', codes: '5-25', value: p => n(p.iief_12m) },
  { name: 'pde5_12m', label: '12. ay PDE5 inhibitoru', unit: '-', codes: '0=Hayir, 1=Evet', value: p => b(p.pde5_12m) },
  { name: 'psa_12m', label: '12. ay PSA', unit: 'ng/mL', codes: 'Sayisal', value: p => n(p.psa_12m) },

  // Kontinansa ulaşma süresi
  { name: 'first_dry_date', label: 'Ilk kuru tarih (0 ped)', unit: 'YYYY-MM-DD', codes: 'Tarih', value: p => s(p.first_dry_date) },
  { name: 'days_to_dry', label: 'Kontinansa ulasma suresi', unit: 'gun', codes: 'Sayisal (otomatik)', value: p => calcTimeToContinenceDays(getPatientOpDate(p), p.first_dry_date) ?? '' },

  // Onkolojik takip
  { name: 'adj_tx', label: 'Adjuvan/kurtarma tedavisi', unit: '-', codes: '0=Yok, 1=RT, 2=ADT, 3=RT+ADT', value: p => codeMap(normalizeAdjuvant(p.adjuvant_treatment), ADJ_CODE) },
  { name: 'bcr', label: 'Biyokimyasal nuks (BCR)', unit: '-', codes: '0=Hayir, 1=Evet (PSA >0.2 dogrulanmis)', value: p => b(p.bcr) },
  { name: 'bcr_date', label: 'BCR tarihi', unit: 'YYYY-MM-DD', codes: 'Tarih', value: p => s(p.bcr_date) },
  { name: 'last_fu_date', label: 'Son takip tarihi', unit: 'YYYY-MM-DD', codes: 'Tarih', value: p => s(p.last_followup_date) }
];

function getColumns(includeIdentity: boolean): CodebookEntry[] {
  return includeIdentity ? [...PROTOCOL_COLUMNS.slice(0, 1), ...IDENTITY_COLUMNS, ...PROTOCOL_COLUMNS.slice(1)] : PROTOCOL_COLUMNS;
}

/**
 * SPSS'e uygun Excel (.xlsx) çıktısı:
 * - Sayfa 1 ("Veri"): tek satır başlık, her satır bir hasta, boş/birleştirilmiş hücre yok.
 * - Sayfa 2 ("KodKitabi"): değişken adı, açıklama, birim, kodlar.
 * Varsayılan olarak kimliksizdir (yalnızca study_id).
 */
export function exportToExcel(patients: Patient[], includeIdentity = false) {
  const cols = getColumns(includeIdentity);
  const wb = XLSX.utils.book_new();

  const dataRows: (string | number)[][] = [
    cols.map(c => c.name),
    ...patients.map((p, idx) => cols.map(c => c.value(p, idx)))
  ];
  const wsData = XLSX.utils.aoa_to_sheet(dataRows);
  XLSX.utils.book_append_sheet(wb, wsData, 'Veri');

  const codebookRows: string[][] = [
    ['degisken_adi', 'aciklama', 'birim', 'kodlar'],
    ...cols.map(c => [c.name, c.label, c.unit, c.codes])
  ];
  const wsCodebook = XLSX.utils.aoa_to_sheet(codebookRows);
  XLSX.utils.book_append_sheet(wb, wsCodebook, 'KodKitabi');

  const dateStr = new Date().toISOString().split('T')[0];
  const tag = includeIdentity ? 'KIMLIKLI' : 'KIMLIKSIZ';
  XLSX.writeFile(wb, `RARP_SPSS_${tag}_${dateStr}.xlsx`);
}

function escapeCsvCell(val: string | number): string {
  const str = String(val ?? '');
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * SPSS'e uygun UTF-8 BOM CSV çıktısı.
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
