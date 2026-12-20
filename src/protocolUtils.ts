import { Patient, PTStage, SurgicalMargin, DamicoRisk, AdjuvantTreatment } from './types';

// ---------- Tarih yardımcıları ----------

/**
 * ISO YYYY-MM-DD formatındaki tarihi yerel saat dilimi kayması olmadan Date'e çevirir.
 */
export function parseISODate(value?: string | null): Date | null {
  if (!value) return null;
  const trimmed = String(value).trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    const dt = new Date(Number(y), Number(m) - 1, Number(d));
    return isNaN(dt.getTime()) ? null : dt;
  }
  const dt = new Date(trimmed);
  return isNaN(dt.getTime()) ? null : dt;
}

/**
 * İki tarih arasındaki tam gün farkını döner (to - from).
 */
export function diffDaysBetween(fromStr?: string | null, toStr?: string | null): number | null {
  const from = parseISODate(fromStr);
  const to = parseISODate(toStr);
  if (!from || !to) return null;
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((to.getTime() - from.getTime()) / msPerDay);
}

/**
 * Hastanın geçerli ameliyat tarihini (YYYY-MM-DD) döner.
 * Eski kayıtlarda op_date Excel seri sayısı olabileceği için op_date_formatted önceliklidir.
 */
export function getPatientOpDate(p: Patient): string | null {
  if (p.op_date_formatted && /^\d{4}-\d{2}-\d{2}/.test(p.op_date_formatted.trim())) {
    return p.op_date_formatted.trim().slice(0, 10);
  }
  if (p.op_date && /^\d{4}-\d{2}-\d{2}/.test(p.op_date.trim())) {
    return p.op_date.trim().slice(0, 10);
  }
  return null;
}

/**
 * Bugünden ameliyat tarihine kadar geçen gün sayısı (gelecek tarihler negatif olur).
 */
export function getDaysSinceOp(p: Patient, refDate: Date = new Date()): number | null {
  const opDateStr = getPatientOpDate(p);
  const opDate = parseISODate(opDateStr);
  if (!opDate) return null;
  const today = new Date(refDate.getFullYear(), refDate.getMonth(), refDate.getDate());
  const msPerDay = 1000 * 60 * 60 * 24;
  return Math.round((today.getTime() - opDate.getTime()) / msPerDay);
}

// ---------- Otomatik hesaplamalar ----------

export function calcBMI(heightCm?: number | null, weightKg?: number | null): number | null {
  if (!heightCm || !weightKg || heightCm <= 0 || weightKg <= 0) return null;
  const hM = heightCm / 100;
  return Number((weightKg / (hM * hM)).toFixed(1));
}

export function calcCatheterDuration(opDate?: string | null, catheterRemovalDate?: string | null): number | null {
  const diff = diffDaysBetween(opDate, catheterRemovalDate);
  if (diff === null || diff < 0) return null;
  return diff;
}

export function calcTimeToContinenceDays(opDate?: string | null, firstDryDate?: string | null): number | null {
  const diff = diffDaysBetween(opDate, firstDryDate);
  if (diff === null || diff < 0) return null;
  return diff;
}

export function calcCompleteContinence(pad?: number | null): boolean | null {
  if (pad === null || pad === undefined || isNaN(Number(pad))) return null;
  return Number(pad) === 0;
}

export function calcSocialContinence(pad?: number | null): boolean | null {
  if (pad === null || pad === undefined || isNaN(Number(pad))) return null;
  const n = Number(pad);
  return n >= 0 && n <= 1;
}

export interface DamicoCalcResult {
  risk: DamicoRisk | null;
  reasons: string[];
  missing: string[];
  partial: boolean;
}

/**
 * Standart D'Amico risk sınıflaması (PSA, klinik T evresi, biyopsi ISUP):
 * - Yüksek: PSA >20 VEYA ISUP 4–5 (Gleason ≥8) VEYA ≥cT2c
 * - Orta:   PSA >10–20 VEYA ISUP 2–3 (Gleason 7) VEYA cT2b
 * - Düşük:  PSA ≤10 VE ISUP 1 (Gleason ≤6) VE cT1c/cT2a
 */
export function calcDamicoRisk(
  psaRaw?: number | string | null,
  clinicalT?: string | null,
  biopsyIsupRaw?: number | string | null
): DamicoCalcResult {
  const psa = toNumericScore(psaRaw);
  const isup = toNumericScore(biopsyIsupRaw);
  const ct = clinicalT ? String(clinicalT).trim() : '';

  const missing: string[] = [];
  if (psa === null) missing.push('Preop PSA');
  if (!ct) missing.push('Klinik T evresi');
  if (isup === null || isup < 1 || isup > 5) missing.push('Biyopsi ISUP');

  const highReasons: string[] = [];
  if (psa !== null && psa > 20) highReasons.push(`PSA >20 (${psa})`);
  if (isup !== null && isup >= 4 && isup <= 5) highReasons.push(`ISUP ${isup} (Gleason ≥8)`);
  if (ct === 'cT2c' || ct === 'cT3a' || ct === 'cT3b') highReasons.push(`Klinik evre ${ct}`);

  if (highReasons.length > 0) {
    return { risk: 'Yüksek', reasons: highReasons, missing, partial: missing.length > 0 };
  }

  const interReasons: string[] = [];
  if (psa !== null && psa > 10 && psa <= 20) interReasons.push(`PSA 10–20 (${psa})`);
  if (isup !== null && (isup === 2 || isup === 3)) interReasons.push(`ISUP ${isup} (Gleason 7)`);
  if (ct === 'cT2b') interReasons.push(`Klinik evre ${ct}`);

  if (interReasons.length > 0) {
    return { risk: 'Orta', reasons: interReasons, missing, partial: missing.length > 0 };
  }

  if (missing.length === 0) {
    return {
      risk: 'Düşük',
      reasons: [`PSA ≤10 (${psa})`, `ISUP 1 (Gleason ≤6)`, `Klinik evre ${ct}`],
      missing: [],
      partial: false
    };
  }

  return { risk: null, reasons: [], missing, partial: true };
}

// ---------- Eski değerleri normalize etme ----------

export function getTechnique(p: Patient): 'HOOD' | 'STANDART' {
  return (p.technique || p.group_name || 'HOOD') === 'STANDART' ? 'STANDART' : 'HOOD';
}

export function normalizeDamico(val?: string | null): DamicoRisk | '' {
  if (!val) return '';
  const t = String(val).trim();
  if (t === '1' || t.toLowerCase().includes('düşük') || t.toLowerCase().includes('dusuk')) return 'Düşük';
  if (t === '2' || t.toLowerCase().includes('orta')) return 'Orta';
  if (t === '3' || t.toLowerCase().includes('yüksek') || t.toLowerCase().includes('yuksek')) return 'Yüksek';
  return '';
}

export function normalizeSurgicalMargin(val?: string | null): SurgicalMargin | '' {
  if (!val) return '';
  const t = String(val).trim().toLowerCase();
  if (t === '0' || t.includes('negatif') || t.includes('(-)')) return 'Negatif';
  if (t === '1' || t.includes('pozitif') || t.includes('(+)')) return 'Pozitif';
  return '';
}

export function normalizeAdjuvant(val?: string | null): AdjuvantTreatment {
  if (!val) return 'Yok';
  const t = String(val).replace(/\s+/g, '').toUpperCase();
  if (t === 'RT+ADT' || t === 'ADT+RT') return 'RT+ADT';
  if (t === 'RT') return 'RT';
  if (t === 'ADT') return 'ADT';
  return 'Yok';
}

export function getLegacyIncontinence(p: Patient, period: '1m' | '3m' | '6m' | '12m'): string | null {
  const eski = p[`eski_incontinence_${period}` as keyof Patient] as string | null | undefined;
  const orig = p[`incontinence_${period}` as keyof Patient] as string | null | undefined;
  const val = (eski && String(eski).trim()) || (orig && String(orig).trim()) || '';
  return val || null;
}

export function toNumericScore(val: number | string | null | undefined): number | null {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  return isNaN(n) ? null : n;
}

// ---------- Patoloji serbest metin ayrıştırıcısı ----------

export interface PathologyParseResult {
  pt_stage: PTStage | null;
  pathology_isup: number | null;
  uncertain: string[];
}

/**
 * Serbest metin pathology alanını (örn. "pT3a, ISUP Grade 2") güvenli biçimde ayrıştırır.
 * Emin olamadığı alt evreleri (örn. pT2c) veya eksik parçaları boş bırakır ve listeler.
 */
export function parsePathologyText(text?: string | null): PathologyParseResult {
  const uncertain: string[] = [];
  if (!text || !text.trim()) {
    return { pt_stage: null, pathology_isup: null, uncertain };
  }

  const raw = text.trim();
  let pt_stage: PTStage | null = null;
  let pathology_isup: number | null = null;

  // pT evresi: yalnızca pT2, pT3a, pT3b, pT4 kesin eşleşir
  if (/\bpT2[abc]\b/i.test(raw)) {
    const subMatch = raw.match(/\b(pT2[abc])\b/i);
    uncertain.push(`pT alt evresi (${subMatch?.[1] || 'pT2x'}) protokolde yalnızca pT2/pT3a/pT3b/pT4 olduğu için boş bırakıldı.`);
  } else if (/\bpT4\b/i.test(raw)) {
    pt_stage = 'pT4';
  } else if (/\bpT3b\b/i.test(raw)) {
    pt_stage = 'pT3b';
  } else if (/\bpT3a\b/i.test(raw)) {
    pt_stage = 'pT3a';
  } else if (/\bpT2\b/i.test(raw)) {
    pt_stage = 'pT2';
  } else {
    uncertain.push(`pT evresi metinden çıkarılamadı ("${raw}").`);
  }

  // ISUP Grade 1–5
  const isupMatch = raw.match(/ISUP\s*(?:Grade|G)?\s*([1-5])\b/i);
  if (isupMatch) {
    pathology_isup = Number(isupMatch[1]);
  } else {
    uncertain.push(`Patolojik ISUP skoru metinden çıkarılamadı ("${raw}").`);
  }

  return { pt_stage, pathology_isup, uncertain };
}

// ---------- Doğrulama kuralları ----------

export interface ValidationIssue {
  field: string;
  label: string;
  message: string;
}

function checkIntRange(
  issues: ValidationIssue[],
  value: unknown,
  field: string,
  label: string,
  min: number,
  max: number
) {
  if (value === null || value === undefined || value === '') return;
  const n = Number(value);
  if (isNaN(n) || !Number.isInteger(n) || n < min || n > max) {
    issues.push({
      field,
      label,
      message: `${label} ${min}–${max} arasında tam sayı olmalıdır.`
    });
  }
}

export function validatePatient(p: Patient): ValidationIssue[] {
  const issues: ValidationIssue[] = [];

  if (!p.patient_name || !p.patient_name.trim()) {
    issues.push({ field: 'patient_name', label: 'Hasta Adı', message: 'Hasta adı soyadı zorunludur.' });
  }

  // Skor aralıkları
  checkIntRange(issues, p.pirads, 'pirads', 'PI-RADS', 1, 5);
  checkIntRange(issues, p.biopsy_isup, 'biopsy_isup', 'Biyopsi ISUP', 1, 5);
  checkIntRange(issues, p.pathology_isup, 'pathology_isup', 'Patolojik ISUP', 1, 5);

  checkIntRange(issues, p.ipss_preop, 'ipss_preop', 'Preop IPSS', 0, 35);
  checkIntRange(issues, p.iief_preop, 'iief_preop', 'Preop IIEF-5', 5, 25);

  checkIntRange(issues, p.pad_3m, 'pad_3m', '3. ay ped sayısı', 0, 10);
  checkIntRange(issues, p.iciq_3m, 'iciq_3m', '3. ay ICIQ-SF', 0, 21);
  checkIntRange(issues, p.ipss_3m, 'ipss_3m', '3. ay IPSS', 0, 35);
  checkIntRange(issues, p.iief_3m, 'iief_3m', '3. ay IIEF-5', 5, 25);

  checkIntRange(issues, p.pad_6m, 'pad_6m', '6. ay ped sayısı', 0, 10);
  checkIntRange(issues, p.iciq_6m, 'iciq_6m', '6. ay ICIQ-SF', 0, 21);
  checkIntRange(issues, p.ipss_6m, 'ipss_6m', '6. ay IPSS', 0, 35);
  checkIntRange(issues, p.iief_6m, 'iief_6m', '6. ay IIEF-5', 5, 25);

  checkIntRange(issues, p.pad_12m, 'pad_12m', '12. ay ped sayısı', 0, 10);
  checkIntRange(issues, p.iciq_12m, 'iciq_12m', '12. ay ICIQ-SF', 0, 21);
  checkIntRange(issues, p.ipss_12m, 'ipss_12m', '12. ay IPSS', 0, 35);
  checkIntRange(issues, p.iief_12m, 'iief_12m', '12. ay IIEF-5', 5, 25);

  // Tarih kontrolleri: vizit tarihleri ameliyat tarihinden önce olamaz
  const opDateStr = getPatientOpDate(p);
  if (opDateStr) {
    const dateChecks: { field: keyof Patient; label: string }[] = [
      { field: 'visit_date_3m', label: '3. ay vizit tarihi' },
      { field: 'visit_date_6m', label: '6. ay vizit tarihi' },
      { field: 'visit_date_12m', label: '12. ay vizit tarihi' },
      { field: 'bcr_date', label: 'BCR tarihi' },
      { field: 'last_followup_date', label: 'Son takip tarihi' },
    ];
    for (const dc of dateChecks) {
      const val = p[dc.field] as string | null | undefined;
      if (val && String(val).trim()) {
        const diff = diffDaysBetween(opDateStr, val);
        if (diff !== null && diff < 0) {
          issues.push({
            field: dc.field,
            label: dc.label,
            message: `${dc.label} ameliyat tarihinden (${opDateStr}) önce olamaz.`
          });
        }
      }
    }
  }

  return issues;
}

// ---------- Eksik veri kontrolü (rozet & filtre) ----------

/**
 * Birincil sonlanım için zorunlu alanlar + prospektif hastada onam tarihi kontrolü.
 * Eksik alan etiketlerini döner.
 */
export function getMissingDataReasons(p: Patient): string[] {
  const missing: string[] = [];

  if (p.included === false) {
    // Dışlanan hastalarda prospektif onam eksikliği dışındakileri yalnızca bilgi olarak tutabiliriz
    if (p.data_period === 'Prospektif' && (!p.consent_date || !p.consent_date.trim())) {
      missing.push('Onam tarihi');
    }
    return missing;
  }

  const tech = p.technique || p.group_name;
  if (!tech) missing.push('Teknik');
  if (!getPatientOpDate(p)) missing.push('Ameliyat tarihi');
  if (p.pad_3m === null || p.pad_3m === undefined) missing.push('3. ay ped');
  if (p.data_period === 'Prospektif' && (!p.consent_date || !p.consent_date.trim())) {
    missing.push('Onam tarihi');
  }

  return missing;
}

export function hasMissingPrimaryData(p: Patient): boolean {
  return getMissingDataReasons(p).length > 0;
}

export function getNextStudyIdPreview(patients: Patient[]): string {
  let maxNum = 0;
  for (const p of patients) {
    if (!p.study_id) continue;
    const match = /^RARP-(\d+)$/i.exec(String(p.study_id).trim());
    if (match) {
      const num = Number(match[1]);
      if (num > maxNum) maxNum = num;
    }
  }
  return `RARP-${String(maxNum + 1).padStart(3, '0')}`;
}

/**
 * Formdan kaydederken mevcut DB şemasıyla uyumlu temiz payload oluşturur.
 */
export function preparePatientForSave(formData: Patient): Patient {
  const tech = getTechnique(formData);
  const opDate = getPatientOpDate(formData) || formData.op_date_formatted || null;

  return {
    ...formData,
    study_id: formData.study_id && formData.study_id.trim() ? formData.study_id.trim() : null,
    group_name: tech,
    technique: tech,
    op_date_formatted: opDate,
    op_date: formData.op_date || opDate,
    bmi: formData.bmi !== null && formData.bmi !== undefined && !isNaN(Number(formData.bmi))
      ? Number(formData.bmi)
      : null,
    catheter_duration_days:
      formData.catheter_duration_days !== null &&
      formData.catheter_duration_days !== undefined &&
      !isNaN(Number(formData.catheter_duration_days))
        ? Number(formData.catheter_duration_days)
        : null,
    pirads: formData.pirads !== null && formData.pirads !== '' && formData.pirads !== undefined
      ? String(formData.pirads)
      : null,
    biopsy_isup: formData.biopsy_isup !== null && formData.biopsy_isup !== '' && formData.biopsy_isup !== undefined
      ? String(formData.biopsy_isup)
      : null,
    consent_date: formData.consent_date || null,
    catheter_removal_date: formData.catheter_removal_date || null,
    visit_date_cath: formData.visit_date_cath || null,
    visit_date_3m: formData.visit_date_3m || null,
    visit_date_6m: formData.visit_date_6m || null,
    visit_date_12m: formData.visit_date_12m || null,
    first_dry_date: formData.first_dry_date || null,
    bcr_date: formData.bcr_date || null,
    last_followup_date: formData.last_followup_date || null,
    psm_locations: Array.isArray(formData.psm_locations) ? formData.psm_locations : [],
    included: formData.included !== false,
    exclusion_reason: formData.included === false ? (formData.exclusion_reason || null) : null,
  };
}
