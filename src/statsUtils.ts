import { Patient } from './types';
import {
  calcBMI,
  calcCatheterDuration,
  calcCompleteContinence,
  calcSocialContinence,
  getPatientOpDate,
  getTechnique,
  normalizeSurgicalMargin,
  toNumericScore
} from './protocolUtils';

export interface DescriptiveNumericRow {
  variableName: string;
  unit: string;
  hoodN: number;
  hoodMean: number | null;
  hoodSD: number | null;
  hoodMedian: number | null;
  standartN: number;
  standartMean: number | null;
  standartSD: number | null;
  standartMedian: number | null;
}

export interface DescriptiveCategoricalRow {
  variableName: string;
  hoodCount: number;
  hoodDenom: number;
  hoodPct: number | null;
  standartCount: number;
  standartDenom: number;
  standartPct: number | null;
}

function calcMean(arr: number[]): number | null {
  if (arr.length === 0) return null;
  return Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2));
}

function calcSD(arr: number[]): number | null {
  if (arr.length <= 1) return null;
  const m = arr.reduce((a, b) => a + b, 0) / arr.length;
  const variance = arr.reduce((acc, v) => acc + Math.pow(v - m, 2), 0) / (arr.length - 1);
  return Number(Math.sqrt(variance).toFixed(2));
}

function calcMedian(arr: number[]): number | null {
  if (arr.length === 0) return null;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const val = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
  return Number(val.toFixed(2));
}

function summarizeNumeric(vals: number[]) {
  return {
    n: vals.length,
    mean: calcMean(vals),
    sd: calcSD(vals),
    median: calcMedian(vals)
  };
}

/**
 * YALNIZCA TANIMLAYICI ÖZET:
 * p değeri hesaplamaz; tez analizi SPSS/R gibi istatistik yazılımlarında yapılmalıdır.
 * Yalnızca included !== false olan hastaları kapsar ve 0 değerlerini geçerli veri sayar.
 */
export function computeDescriptiveNumeric(patients: Patient[]): DescriptiveNumericRow[] {
  const included = patients.filter(p => p.included !== false);
  const hood = included.filter(p => getTechnique(p) === 'HOOD');
  const std = included.filter(p => getTechnique(p) === 'STANDART');

  const specs: { name: string; unit: string; get: (p: Patient) => number | null }[] = [
    { name: 'Yaş', unit: 'yıl', get: p => toNumericScore(p.age) },
    { name: 'BMI', unit: 'kg/m²', get: p => calcBMI(p.height_cm, p.weight_kg) ?? toNumericScore(p.bmi) },
    { name: 'Preop PSA', unit: 'ng/mL', get: p => toNumericScore(p.psa_preop) },
    { name: 'Prostat Hacmi', unit: 'cc', get: p => toNumericScore(p.prostate_volume) },
    { name: 'Preop IPSS', unit: 'puan', get: p => toNumericScore(p.ipss_preop) },
    { name: 'Preop IIEF-5', unit: 'puan', get: p => toNumericScore(p.iief_preop) },
    { name: 'Konsol Süresi', unit: 'dk', get: p => toNumericScore(p.console_time) },
    { name: 'Tahmini Kan Kaybı', unit: 'mL', get: p => toNumericScore(p.blood_loss) },
    { name: 'Yatış Süresi', unit: 'gün', get: p => toNumericScore(p.hospital_stay_days) },
    { name: 'Kateter Süresi', unit: 'gün', get: p => calcCatheterDuration(getPatientOpDate(p), p.catheter_removal_date) ?? toNumericScore(p.catheter_duration_days) },
    { name: 'Kateter Çekimi Ped', unit: 'ped/gün', get: p => toNumericScore(p.pad_cath) },
    { name: '3. Ay Ped', unit: 'ped/gün', get: p => toNumericScore(p.pad_3m) },
    { name: '3. Ay ICIQ-SF', unit: 'puan', get: p => toNumericScore(p.iciq_3m) },
    { name: '3. Ay IPSS', unit: 'puan', get: p => toNumericScore(p.ipss_3m) },
    { name: '3. Ay IIEF-5', unit: 'puan', get: p => toNumericScore(p.iief_3m) },
    { name: '6. Ay Ped', unit: 'ped/gün', get: p => toNumericScore(p.pad_6m) },
    { name: '6. Ay ICIQ-SF', unit: 'puan', get: p => toNumericScore(p.iciq_6m) },
    { name: '6. Ay IPSS', unit: 'puan', get: p => toNumericScore(p.ipss_6m) },
    { name: '6. Ay IIEF-5', unit: 'puan', get: p => toNumericScore(p.iief_6m) },
    { name: '12. Ay Ped', unit: 'ped/gün', get: p => toNumericScore(p.pad_12m) },
    { name: '12. Ay ICIQ-SF', unit: 'puan', get: p => toNumericScore(p.iciq_12m) },
    { name: '12. Ay IPSS', unit: 'puan', get: p => toNumericScore(p.ipss_12m) },
    { name: '12. Ay IIEF-5', unit: 'puan', get: p => toNumericScore(p.iief_12m) }
  ];

  return specs.map(spec => {
    const hVals = hood.map(spec.get).filter((v): v is number => v !== null);
    const sVals = std.map(spec.get).filter((v): v is number => v !== null);
    const hs = summarizeNumeric(hVals);
    const ss = summarizeNumeric(sVals);
    return {
      variableName: spec.name,
      unit: spec.unit,
      hoodN: hs.n,
      hoodMean: hs.mean,
      hoodSD: hs.sd,
      hoodMedian: hs.median,
      standartN: ss.n,
      standartMean: ss.mean,
      standartSD: ss.sd,
      standartMedian: ss.median
    };
  });
}

function summarizeBool(group: Patient[], getter: (p: Patient) => boolean | null) {
  const valid = group.map(getter).filter((v): v is boolean => v !== null);
  const count = valid.filter(Boolean).length;
  const denom = valid.length;
  const pct = denom > 0 ? Number(((count / denom) * 100).toFixed(1)) : null;
  return { count, denom, pct };
}

export function computeDescriptiveCategorical(patients: Patient[]): DescriptiveCategoricalRow[] {
  const included = patients.filter(p => p.included !== false);
  const hood = included.filter(p => getTechnique(p) === 'HOOD');
  const std = included.filter(p => getTechnique(p) === 'STANDART');

  const specs: { name: string; get: (p: Patient) => boolean | null }[] = [
    { name: 'Prospektif dönem', get: p => p.data_period ? p.data_period === 'Prospektif' : null },
    { name: 'Transfüzyon (Evet)', get: p => p.transfusion === 1 ? true : p.transfusion === 0 ? false : null },
    { name: 'Lenf nodu diseksiyonu (Evet)', get: p => p.lnd === 1 ? true : p.lnd === 0 ? false : null },
    { name: 'Açığa geçiş (Evet)', get: p => p.conversion_to_open === true ? true : p.conversion_to_open === false ? false : null },
    { name: 'Postop komplikasyon (Evet)', get: p => p.postop_complication === true ? true : p.postop_complication === false ? false : null },
    {
      name: 'Pozitif cerrahi sınır (PSM)',
      get: p => {
        const m = normalizeSurgicalMargin(p.surgical_margin);
        return m === 'Pozitif' ? true : m === 'Negatif' ? false : null;
      }
    },
    { name: 'Ekstraprostatik yayılım (EPE)', get: p => p.extraprostatic_extension === true ? true : p.extraprostatic_extension === false ? false : null },
    { name: 'Seminal vezikül invazyonu (SVI)', get: p => p.seminal_vesicle_invasion === true ? true : p.seminal_vesicle_invasion === false ? false : null },
    { name: '3. ay tam kontinans (0 ped — birincil)', get: p => calcCompleteContinence(p.pad_3m) },
    { name: '3. ay sosyal kontinans (0–1 ped)', get: p => calcSocialContinence(p.pad_3m) },
    { name: '6. ay tam kontinans (0 ped)', get: p => calcCompleteContinence(p.pad_6m) },
    { name: '12. ay tam kontinans (0 ped)', get: p => calcCompleteContinence(p.pad_12m) },
    { name: 'Biyokimyasal nüks (BCR)', get: p => p.bcr === true ? true : p.bcr === false ? false : null }
  ];

  return specs.map(spec => {
    const h = summarizeBool(hood, spec.get);
    const s = summarizeBool(std, spec.get);
    return {
      variableName: spec.name,
      hoodCount: h.count,
      hoodDenom: h.denom,
      hoodPct: h.pct,
      standartCount: s.count,
      standartDenom: s.denom,
      standartPct: s.pct
    };
  });
}
