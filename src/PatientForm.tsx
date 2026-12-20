import React, { useState, useMemo } from 'react';
import {
  Patient,
  getInitialPatient,
  EXCLUSION_REASONS,
  ASA_OPTIONS,
  MRI_LESION_LOCATIONS,
  CLINICAL_T_STAGES,
  DAMICO_OPTIONS,
  NERVE_SPARING_OPTIONS,
  CLAVIEN_DINDO_OPTIONS,
  PT_STAGE_OPTIONS,
  SURGICAL_MARGIN_OPTIONS,
  PSM_LOCATION_OPTIONS,
  PN_STAGE_OPTIONS,
  VISIT_MODE_OPTIONS,
  ADJUVANT_OPTIONS,
  PSMLocation
} from './types';
import {
  calcBMI,
  calcCatheterDuration,
  calcCompleteContinence,
  calcSocialContinence,
  calcTimeToContinenceDays,
  getLegacyIncontinence,
  getPatientOpDate,
  normalizeAdjuvant,
  normalizeDamico,
  normalizeSurgicalMargin,
  parsePathologyText,
  preparePatientForSave,
  toNumericScore,
  validatePatient
} from './protocolUtils';
import {
  Save,
  ClipboardList,
  Stethoscope,
  Scissors,
  HeartPulse,
  Microscope,
  Calendar,
  ShieldAlert,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  Lock,
  Sparkles
} from 'lucide-react';

interface PatientFormProps {
  initialData?: Patient | null;
  onSave: (patient: Patient) => void | Promise<void>;
  onCancel: () => void;
}

type FormTab = 'study' | 'preop' | 'intraop' | 'postop' | 'pathology' | 'followup' | 'oncology';

const inputCls =
  'w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-300 bg-white text-slate-900 font-bold focus:border-blue-600 focus:outline-none text-sm';
const labelCls = 'block text-xs font-black text-slate-800 uppercase tracking-wider mb-1.5';
const readonlyCls =
  'w-full px-3.5 py-2.5 rounded-xl border-2 border-slate-200 bg-slate-100 text-slate-600 font-bold text-sm cursor-not-allowed';

function BoolSelect({
  value,
  onChange,
  yesLabel = 'Evet',
  noLabel = 'Hayır',
  allowEmpty = true
}: {
  value: boolean | null | undefined;
  onChange: (v: boolean | null) => void;
  yesLabel?: string;
  noLabel?: string;
  allowEmpty?: boolean;
}) {
  const strVal = value === true ? '1' : value === false ? '0' : '';
  return (
    <select
      value={strVal}
      onChange={e => {
        if (e.target.value === '') onChange(null);
        else onChange(e.target.value === '1');
      }}
      className={inputCls}
    >
      {allowEmpty && <option value="">Seçiniz...</option>}
      <option value="1">{yesLabel}</option>
      <option value="0">{noLabel}</option>
    </select>
  );
}

function hydratePatient(raw?: Patient | null): Patient {
  const base = getInitialPatient();
  if (!raw) return base;
  const merged: Patient = {
    ...base,
    ...raw,
    technique: raw.technique || raw.group_name || 'HOOD',
    group_name: raw.technique || raw.group_name || 'HOOD',
    data_period: raw.data_period || 'Retrospektif',
    included: raw.included !== false,
    op_date_formatted: getPatientOpDate(raw) || raw.op_date_formatted || '',
    damico: normalizeDamico(raw.damico) || raw.damico || '',
    surgical_margin: normalizeSurgicalMargin(raw.surgical_margin) || raw.surgical_margin || '',
    adjuvant_treatment: normalizeAdjuvant(raw.adjuvant_treatment),
    pirads: toNumericScore(raw.pirads),
    biopsy_isup: toNumericScore(raw.biopsy_isup),
    psm_locations: Array.isArray(raw.psm_locations) ? raw.psm_locations : []
  };
  return merged;
}

export default function PatientForm({ initialData, onSave, onCancel }: PatientFormProps) {
  const [formData, setFormData] = useState<Patient>(() => hydratePatient(initialData));
  const [activeTab, setActiveTab] = useState<FormTab>('study');
  const [isSaving, setIsSaving] = useState(false);
  const [parseFeedback, setParseFeedback] = useState<string[] | null>(null);

  const handleChange = <K extends keyof Patient>(field: K, value: Patient[K]) => {
    setFormData(prev => {
      const next = { ...prev, [field]: value };
      if (field === 'technique' && (value === 'HOOD' || value === 'STANDART')) {
        next.group_name = value;
      }
      if (field === 'op_date_formatted') {
        next.op_date = (value as string) || null;
      }
      if (field === 'included' && value === true) {
        next.exclusion_reason = '';
      }
      return next;
    });
  };

  const handleTogglePSM = (loc: PSMLocation) => {
    setFormData(prev => {
      const curr = Array.isArray(prev.psm_locations) ? [...prev.psm_locations] : [];
      const exists = curr.includes(loc);
      return {
        ...prev,
        psm_locations: exists ? curr.filter(x => x !== loc) : [...curr, loc]
      };
    });
  };

  const opDateStr = getPatientOpDate(formData);
  const computedBmi = calcBMI(formData.height_cm, formData.weight_kg);
  const computedCathDays = calcCatheterDuration(opDateStr, formData.catheter_removal_date);
  const computedTimeToDry = calcTimeToContinenceDays(opDateStr, formData.first_dry_date);

  const validationIssues = useMemo(() => validatePatient(formData), [formData]);
  const issueMap = useMemo(() => {
    const map: Record<string, string> = {};
    validationIssues.forEach(i => {
      map[i.field] = i.message;
    });
    return map;
  }, [validationIssues]);

  const prospectiveConsentMissing =
    formData.data_period === 'Prospektif' && (!formData.consent_date || !formData.consent_date.trim());

  const legacy1mInc = getLegacyIncontinence(formData, '1m');
  const hasLegacy1m =
    Boolean(legacy1mInc) ||
    (formData.ipss_1m !== null && formData.ipss_1m !== undefined) ||
    (formData.iief_1m !== null && formData.iief_1m !== undefined);

  const handleApplyPathologyParse = () => {
    const res = parsePathologyText(formData.pathology);
    setFormData(prev => ({
      ...prev,
      pt_stage: prev.pt_stage || res.pt_stage || '',
      pathology_isup: prev.pathology_isup ?? res.pathology_isup ?? null
    }));
    setParseFeedback(
      res.uncertain.length > 0
        ? res.uncertain
        : ['Eski patoloji metni pT evresi ve ISUP skoruna başarıyla ayrıştırıldı.']
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (validationIssues.length > 0) {
      const msg = validationIssues.map(i => `• ${i.message}`).join('\n');
      alert(`Lütfen aşağıdaki doğrulama hatalarını düzeltin:\n\n${msg}`);
      return;
    }

    setIsSaving(true);
    try {
      const payload = preparePatientForSave(formData);
      await onSave(payload);
    } finally {
      setIsSaving(false);
    }
  };

  const parseIntOrNull = (val: string) => (val === '' ? null : Number(val));
  const parseFloatOrNull = (val: string) => (val === '' ? null : Number(val));

  const tabs: { key: FormTab; label: string; icon: React.ReactNode }[] = [
    { key: 'study', label: 'Çalışma', icon: <ClipboardList size={15} /> },
    { key: 'preop', label: 'Preop', icon: <Stethoscope size={15} /> },
    { key: 'intraop', label: 'İntraop', icon: <Scissors size={15} /> },
    { key: 'postop', label: 'Postop', icon: <HeartPulse size={15} /> },
    { key: 'pathology', label: 'Patoloji (1. ay)', icon: <Microscope size={15} /> },
    { key: 'followup', label: 'Takip (Kateter / 3 / 6 / 12. ay)', icon: <Calendar size={15} /> },
    { key: 'oncology', label: 'Onkolojik', icon: <ShieldAlert size={15} /> }
  ];

  const renderIssue = (field: string) =>
    issueMap[field] ? (
      <p className="text-[11px] text-rose-600 font-bold mt-1 flex items-center gap-1">
        <AlertTriangle size={12} /> {issueMap[field]}
      </p>
    ) : null;

  const renderContinenceBadges = (pad: number | null | undefined) => {
    const c0 = calcCompleteContinence(pad);
    const cs = calcSocialContinence(pad);
    return (
      <div className="flex flex-wrap gap-2 mt-2">
        <span
          className={`px-2.5 py-1 rounded-lg text-[11px] font-black border ${
            c0 === true
              ? 'bg-emerald-100 text-emerald-900 border-emerald-300'
              : c0 === false
                ? 'bg-rose-50 text-rose-800 border-rose-200'
                : 'bg-slate-100 text-slate-500 border-slate-200'
          }`}
        >
          Tam kontinans (0 ped): {c0 === null ? '—' : c0 ? 'Evet' : 'Hayır'}
        </span>
        <span
          className={`px-2.5 py-1 rounded-lg text-[11px] font-black border ${
            cs === true
              ? 'bg-blue-100 text-blue-900 border-blue-300'
              : cs === false
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-slate-100 text-slate-500 border-slate-200'
          }`}
        >
          Sosyal kontinans (0–1 ped): {cs === null ? '—' : cs ? 'Evet' : 'Hayır'}
        </span>
      </div>
    );
  };

  const renderVisitBlock = (period: '3m' | '6m' | '12m', title: string) => {
    const dateKey = `visit_date_${period}` as keyof Patient;
    const modeKey = `visit_mode_${period}` as keyof Patient;
    const padKey = `pad_${period}` as keyof Patient;
    const iciqKey = `iciq_${period}` as keyof Patient;
    const ipssKey = `ipss_${period}` as keyof Patient;
    const iiefKey = `iief_${period}` as keyof Patient;
    const pde5Key = `pde5_${period}` as keyof Patient;
    const psaKey = `psa_${period}` as keyof Patient;
    const legacyInc = getLegacyIncontinence(formData, period);
    const padVal = formData[padKey] as number | null | undefined;

    return (
      <div className="p-5 bg-slate-50 rounded-2xl border-2 border-slate-200 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
          <h3 className="text-sm font-black uppercase tracking-wider text-blue-800">{title}</h3>
          {renderContinenceBadges(padVal)}
        </div>

        {legacyInc && (
          <div className="px-3.5 py-2.5 bg-amber-50 border border-amber-300 rounded-xl text-xs font-bold text-amber-900 flex items-center gap-2">
            <Lock size={14} className="shrink-0" />
            <span>
              Eski kayıt (salt okunur — <code>eski_incontinence_{period}</code>):{' '}
              <strong className="font-mono">{legacyInc}</strong> — Yeni ped ve ICIQ-SF alanlarına elle aktarınız.
            </span>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <div>
            <label className={labelCls}>Vizit Tarihi</label>
            <input
              type="date"
              value={(formData[dateKey] as string) || ''}
              onChange={e => handleChange(dateKey, e.target.value as any)}
              className={inputCls}
            />
            {renderIssue(dateKey)}
          </div>

          <div>
            <label className={labelCls}>Değerlendirme Şekli</label>
            <select
              value={(formData[modeKey] as string) || ''}
              onChange={e => handleChange(modeKey, e.target.value as any)}
              className={inputCls}
            >
              <option value="">Seçiniz...</option>
              {VISIT_MODE_OPTIONS.map(m => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className={labelCls}>Günlük Ped Sayısı (0–10)</label>
            <input
              type="number"
              min={0}
              max={10}
              step={1}
              placeholder="0–10"
              value={padVal ?? ''}
              onChange={e => handleChange(padKey, parseIntOrNull(e.target.value) as any)}
              className={inputCls}
            />
            {renderIssue(padKey)}
          </div>

          <div>
            <label className={labelCls}>ICIQ-SF Toplam (0–21)</label>
            <input
              type="number"
              min={0}
              max={21}
              step={1}
              placeholder="0–21"
              value={(formData[iciqKey] as number | null | undefined) ?? ''}
              onChange={e => handleChange(iciqKey, parseIntOrNull(e.target.value) as any)}
              className={inputCls}
            />
            {renderIssue(iciqKey)}
          </div>

          <div>
            <label className={labelCls}>IPSS (0–35)</label>
            <input
              type="number"
              min={0}
              max={35}
              step={1}
              placeholder="0–35"
              value={(formData[ipssKey] as number | null | undefined) ?? ''}
              onChange={e => handleChange(ipssKey, parseIntOrNull(e.target.value) as any)}
              className={inputCls}
            />
            {renderIssue(ipssKey)}
          </div>

          <div>
            <label className={labelCls}>IIEF-5 (5–25)</label>
            <input
              type="number"
              min={5}
              max={25}
              step={1}
              placeholder="5–25"
              value={(formData[iiefKey] as number | null | undefined) ?? ''}
              onChange={e => handleChange(iiefKey, parseIntOrNull(e.target.value) as any)}
              className={inputCls}
            />
            {renderIssue(iiefKey)}
          </div>

          <div>
            <label className={labelCls}>PDE5 İnhibitörü Kullanımı</label>
            <BoolSelect
              value={formData[pde5Key] as boolean | null | undefined}
              onChange={v => handleChange(pde5Key, v as any)}
            />
          </div>

          <div>
            <label className={labelCls}>PSA (ng/mL)</label>
            <input
              type="number"
              step="0.001"
              min={0}
              placeholder="0.01"
              value={(formData[psaKey] as number | null | undefined) ?? ''}
              onChange={e => handleChange(psaKey, parseFloatOrNull(e.target.value) as any)}
              className={inputCls}
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white rounded-2xl p-6 shadow-xl border border-slate-200 text-slate-900">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-slate-200">
        <div>
          <h2 className="text-xl font-black text-slate-900 flex items-center gap-2">
            <ClipboardList className="text-blue-600" size={24} />
            {formData.id ? 'Hasta Kaydını Düzenle' : 'Yeni Hasta Kaydı'}
            {formData.study_id && (
              <span className="ml-1 px-2.5 py-0.5 rounded-lg bg-slate-100 border border-slate-300 text-xs font-mono text-slate-700">
                {formData.study_id}
              </span>
            )}
          </h2>
          <p className="text-xs font-semibold text-slate-600 mt-1">
            Teknik: <strong className="text-blue-700 font-extrabold">{formData.technique || formData.group_name}</strong>{' '}
            · Dönem: <strong>{formData.data_period || '-'}</strong> · Cerrah: <strong>{formData.surgeon || 'FK'}</strong>
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onCancel}
            className="px-4 py-2 text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-all border border-slate-300"
          >
            İptal
          </button>
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs rounded-xl shadow-md shadow-blue-600/30 flex items-center gap-2 transition-all disabled:opacity-50"
          >
            <Save size={16} />
            {isSaving ? 'Kaydediliyor...' : 'Veritabanına Kaydet'}
          </button>
        </div>
      </div>

      {/* Validation summary banner */}
      {validationIssues.length > 0 && (
        <div className="mt-4 p-4 rounded-xl bg-rose-50 border border-rose-300 text-xs font-bold text-rose-900">
          <p className="font-black flex items-center gap-1.5 mb-1">
            <AlertTriangle size={15} /> Kaydetmeden önce düzeltilmesi gereken {validationIssues.length} kural hatası:
          </p>
          <ul className="list-disc pl-5 space-y-0.5 font-semibold">
            {validationIssues.map((i, idx) => (
              <li key={idx}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}

      {prospectiveConsentMissing && (
        <div className="mt-3 p-3.5 rounded-xl bg-amber-50 border border-amber-300 text-xs font-bold text-amber-900 flex items-center gap-2">
          <AlertTriangle size={15} className="shrink-0" />
          Prospektif hastada <strong>onam tarihi (consent_date)</strong> boş. Kayıt kaydedilebilir ancak hasta listesinde{' '}
          <strong>"eksik"</strong> olarak işaretlenecektir.
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 mt-5 border-b border-slate-200 pb-3">
        {tabs.map(tab => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveTab(tab.key)}
            className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-extrabold transition-all ${
              activeTab === tab.key
                ? 'bg-blue-600 text-white shadow-md'
                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-300'
            }`}
          >
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* Form Content */}
      <form onSubmit={handleSubmit} className="mt-6">
        {/* 1. ÇALIŞMA BİLGİLERİ */}
        {activeTab === 'study' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              <div>
                <label className={labelCls}>Study ID</label>
                <input
                  type="text"
                  placeholder="Örn: RARP-001"
                  value={formData.study_id || ''}
                  onChange={e => handleChange('study_id', e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Veri Dönemi</label>
                <select
                  value={formData.data_period || 'Prospektif'}
                  onChange={e => handleChange('data_period', e.target.value as any)}
                  className={inputCls}
                >
                  <option value="Retrospektif">Retrospektif</option>
                  <option value="Prospektif">Prospektif</option>
                </select>
              </div>

              <div>
                <label className={labelCls}>
                  Onam Tarihi {formData.data_period === 'Prospektif' && <span className="text-rose-600">*</span>}
                </label>
                <input
                  type="date"
                  value={formData.consent_date || ''}
                  onChange={e => handleChange('consent_date', e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Cerrahi Teknik *</label>
                <select
                  value={formData.technique || formData.group_name}
                  onChange={e => handleChange('technique', e.target.value as 'HOOD' | 'STANDART')}
                  className={inputCls}
                >
                  <option value="HOOD">HOOD</option>
                  <option value="STANDART">STANDART</option>
                </select>
              </div>

              <div>
                <label className={labelCls}>Cerrah</label>
                <input
                  type="text"
                  value={formData.surgeon || 'FK'}
                  onChange={e => handleChange('surgeon', e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Operasyon Tarihi</label>
                <input
                  type="date"
                  value={formData.op_date_formatted || ''}
                  onChange={e => handleChange('op_date_formatted', e.target.value)}
                  className={inputCls}
                />
              </div>

              <div className="md:col-span-2 lg:col-span-3">
                <label className={labelCls}>Teknik Seçim Gerekçesi (Not)</label>
                <input
                  type="text"
                  placeholder="Bu tekniğin neden seçildiğini kısaca not edin..."
                  value={formData.technique_reason || ''}
                  onChange={e => handleChange('technique_reason', e.target.value)}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Çalışmaya Dahil Mi?</label>
                <BoolSelect
                  value={formData.included !== false}
                  onChange={v => handleChange('included', v !== false)}
                  yesLabel="Evet (Dahil)"
                  noLabel="Hayır (Dışlandı)"
                  allowEmpty={false}
                />
              </div>

              <div className="md:col-span-2">
                <label className={labelCls}>Dışlama Nedeni</label>
                <select
                  value={formData.exclusion_reason || ''}
                  disabled={formData.included !== false}
                  onChange={e => handleChange('exclusion_reason', e.target.value)}
                  className={formData.included !== false ? readonlyCls : inputCls}
                >
                  <option value="">Seçiniz...</option>
                  {EXCLUSION_REASONS.map(r => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="pt-5 border-t border-slate-200">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 mb-4 flex items-center gap-1.5">
                <Lock size={13} /> Hasta Kimlik Bilgileri (Varsayılan SPSS dışa aktarımına dahil edilmez)
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div>
                  <label className={labelCls}>Hasta Adı Soyadı *</label>
                  <input
                    type="text"
                    required
                    placeholder="Örn: AHMET YILMAZ"
                    value={formData.patient_name}
                    onChange={e => handleChange('patient_name', e.target.value.toUpperCase())}
                    className={inputCls}
                  />
                  {renderIssue('patient_name')}
                </div>
                <div>
                  <label className={labelCls}>Protokol No</label>
                  <input
                    type="text"
                    placeholder="Örn: 2026022050"
                    value={formData.protocol || ''}
                    onChange={e => handleChange('protocol', e.target.value)}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className={labelCls}>Telefon No</label>
                  <input
                    type="text"
                    placeholder="5551234567"
                    value={formData.phone || ''}
                    onChange={e => handleChange('phone', e.target.value)}
                    className={inputCls}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* 2. PREOPERATİF */}
        {activeTab === 'preop' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              <div>
                <label className={labelCls}>Yaş (yıl)</label>
                <input
                  type="number"
                  min={18}
                  max={120}
                  value={formData.age ?? ''}
                  onChange={e => handleChange('age', parseIntOrNull(e.target.value))}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Boy (cm)</label>
                <input
                  type="number"
                  step="0.1"
                  min={100}
                  max={250}
                  value={formData.height_cm ?? ''}
                  onChange={e => handleChange('height_cm', parseFloatOrNull(e.target.value))}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Kilo (kg)</label>
                <input
                  type="number"
                  step="0.1"
                  min={30}
                  max={250}
                  value={formData.weight_kg ?? ''}
                  onChange={e => handleChange('weight_kg', parseFloatOrNull(e.target.value))}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>BMI (Otomatik)</label>
                <input
                  type="text"
                  readOnly
                  value={computedBmi ?? formData.bmi ?? '-'}
                  className={readonlyCls}
                />
                {computedBmi === null && formData.bmi !== null && formData.bmi !== undefined && (
                  <p className="text-[10px] text-slate-500 font-semibold mt-1">
                    Eski kayıt değeri gösteriliyor; boy/kilo girilince otomatik hesaplanır.
                  </p>
                )}
              </div>

              <div>
                <label className={labelCls}>ASA Skoru</label>
                <select
                  value={formData.asa_score || ''}
                  onChange={e => handleChange('asa_score', e.target.value)}
                  className={inputCls}
                >
                  <option value="">Seçiniz...</option>
                  {ASA_OPTIONS.map(a => (
                    <option key={a} value={a}>
                      ASA {a}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelCls}>Preop PSA (ng/mL)</label>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={formData.psa_preop ?? ''}
                  onChange={e => handleChange('psa_preop', parseFloatOrNull(e.target.value))}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>Prostat Hacmi (cc)</label>
                <input
                  type="number"
                  step="0.1"
                  min={0}
                  value={formData.prostate_volume ?? ''}
                  onChange={e => handleChange('prostate_volume', parseFloatOrNull(e.target.value))}
                  className={inputCls}
                />
              </div>

              <div>
                <label className={labelCls}>PI-RADS (1–5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  step={1}
                  placeholder="1–5"
                  value={formData.pirads ?? ''}
                  onChange={e => handleChange('pirads', parseIntOrNull(e.target.value))}
                  className={inputCls}
                />
                {renderIssue('pirads')}
              </div>

              <div>
                <label className={labelCls}>MR Lezyon Lokalizasyonu</label>
                <select
                  value={formData.mri_lesion_location || ''}
                  onChange={e => handleChange('mri_lesion_location', e.target.value)}
                  className={inputCls}
                >
                  <option value="">Seçiniz...</option>
                  {MRI_LESION_LOCATIONS.map(l => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelCls}>Klinik T Evresi</label>
                <select
                  value={formData.clinical_t_stage || ''}
                  onChange={e => handleChange('clinical_t_stage', e.target.value)}
                  className={inputCls}
                >
                  <option value="">Seçiniz...</option>
                  {CLINICAL_T_STAGES.map(t => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelCls}>Biyopsi ISUP (1–5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  step={1}
                  placeholder="1–5"
                  value={formData.biopsy_isup ?? ''}
                  onChange={e => handleChange('biopsy_isup', parseIntOrNull(e.target.value))}
                  className={inputCls}
                />
                {renderIssue('biopsy_isup')}
              </div>

              <div>
                <label className={labelCls}>D'Amico Risk Grubu</label>
                <select
                  value={formData.damico || ''}
                  onChange={e => handleChange('damico', e.target.value)}
                  className={inputCls}
                >
                  <option value="">Seçiniz...</option>
                  {DAMICO_OPTIONS.map(d => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelCls}>Preop Kontinans</label>
                <BoolSelect
                  value={formData.preop_continence}
                  onChange={v => handleChange('preop_continence', v)}
                />
              </div>

              <div>
                <label className={labelCls}>Preop IPSS (0–35)</label>
                <input
                  type="number"
                  min={0}
                  max={35}
                  step={1}
                  placeholder="0–35"
                  value={formData.ipss_preop ?? ''}
                  onChange={e => handleChange('ipss_preop', parseIntOrNull(e.target.value))}
                  className={inputCls}
                />
                {renderIssue('ipss_preop')}
              </div>

              <div>
                <label className={labelCls}>Preop IIEF-5 (5–25)</label>
                <input
                  type="number"
                  min={5}
                  max={25}
                  step={1}
                  placeholder="5–25"
                  value={formData.iief_preop ?? ''}
                  onChange={e => handleChange('iief_preop', parseIntOrNull(e.target.value))}
                  className={inputCls}
                />
                {renderIssue('iief_preop')}
              </div>
            </div>

            {/* Komorbiditeler */}
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <label className={labelCls}>Komorbiditeler</label>
              <div className="flex flex-wrap gap-6">
                {[
                  { key: 'comorbidity_dm' as const, label: 'DM (Diyabet)' },
                  { key: 'comorbidity_ht' as const, label: 'HT (Hipertansiyon)' },
                  { key: 'comorbidity_cad' as const, label: 'KAH (Koroner Arter Hastalığı)' }
                ].map(item => (
                  <label key={item.key} className="inline-flex items-center gap-2 text-sm font-bold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(formData[item.key])}
                      onChange={e => handleChange(item.key, e.target.checked)}
                      className="w-4 h-4 accent-blue-600 rounded"
                    />
                    {item.label}
                  </label>
                ))}
              </div>
              <div className="pt-2">
                <label className={labelCls}>Diğer Komorbiditeler (Not)</label>
                <input
                  type="text"
                  placeholder="Varsa diğer ek hastalıklar..."
                  value={formData.comorbidity_other || ''}
                  onChange={e => handleChange('comorbidity_other', e.target.value)}
                  className={inputCls}
                />
              </div>
              {formData.comorbidity && (
                <p className="text-[11px] text-slate-500 font-bold flex items-center gap-1.5">
                  <Lock size={12} /> Eski serbest metin komorbidite (salt okunur): <strong>{formData.comorbidity}</strong>
                </p>
              )}
            </div>
          </div>
        )}

        {/* 3. İNTRAOPERATİF */}
        {activeTab === 'intraop' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            <div>
              <label className={labelCls}>Konsol Süresi (dk)</label>
              <input
                type="number"
                min={0}
                value={formData.console_time ?? ''}
                onChange={e => handleChange('console_time', parseIntOrNull(e.target.value))}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Tahmini Kan Kaybı (mL)</label>
              <input
                type="number"
                min={0}
                value={formData.blood_loss ?? ''}
                onChange={e => handleChange('blood_loss', parseIntOrNull(e.target.value))}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Transfüzyon</label>
              <BoolSelect
                value={formData.transfusion === 1 ? true : formData.transfusion === 0 ? false : null}
                onChange={v => handleChange('transfusion', v ? 1 : 0)}
                allowEmpty={false}
              />
            </div>

            <div>
              <label className={labelCls}>Sinir Koruma</label>
              <select
                value={formData.nerve_sparing || ''}
                onChange={e => handleChange('nerve_sparing', e.target.value)}
                className={inputCls}
              >
                <option value="">Seçiniz...</option>
                {NERVE_SPARING_OPTIONS.map(n => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>Mesane Boynu Koruma</label>
              <BoolSelect
                value={formData.bladder_neck_sparing}
                onChange={v => handleChange('bladder_neck_sparing', v)}
              />
            </div>

            <div>
              <label className={labelCls}>Lenf Nodu Diseksiyonu (LND)</label>
              <BoolSelect
                value={formData.lnd === 1 ? true : formData.lnd === 0 ? false : null}
                onChange={v => handleChange('lnd', v ? 1 : 0)}
                allowEmpty={false}
              />
            </div>

            <div>
              <label className={labelCls}>Açığa Geçiş</label>
              <BoolSelect
                value={Boolean(formData.conversion_to_open)}
                onChange={v => handleChange('conversion_to_open', Boolean(v))}
                allowEmpty={false}
              />
            </div>

            <div>
              <label className={labelCls}>İntraoperatif Komplikasyon</label>
              <BoolSelect
                value={Boolean(formData.intraop_complication)}
                onChange={v => handleChange('intraop_complication', Boolean(v))}
                allowEmpty={false}
              />
            </div>

            <div className="md:col-span-2 lg:col-span-3">
              <label className={labelCls}>İntraoperatif Komplikasyon Notu</label>
              <textarea
                rows={2}
                placeholder="Komplikasyon varsa detayını yazınız..."
                value={formData.intraop_complication_note || ''}
                onChange={e => handleChange('intraop_complication_note', e.target.value)}
                className={inputCls}
              />
            </div>
          </div>
        )}

        {/* 4. POSTOPERATİF */}
        {activeTab === 'postop' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            <div>
              <label className={labelCls}>Yatış Süresi (gün)</label>
              <input
                type="number"
                min={0}
                value={formData.hospital_stay_days ?? ''}
                onChange={e => handleChange('hospital_stay_days', parseIntOrNull(e.target.value))}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Kateter Çekim Tarihi</label>
              <input
                type="date"
                value={formData.catheter_removal_date || ''}
                onChange={e => handleChange('catheter_removal_date', e.target.value)}
                className={inputCls}
              />
              {renderIssue('catheter_removal_date')}
            </div>

            <div>
              <label className={labelCls}>Kateter Süresi (gün, Otomatik)</label>
              <input
                type="text"
                readOnly
                value={computedCathDays !== null ? `${computedCathDays} gün` : '-'}
                className={readonlyCls}
              />
            </div>

            <div>
              <label className={labelCls}>Dren Süresi (gün)</label>
              <input
                type="number"
                min={0}
                value={formData.drain_duration_days ?? ''}
                onChange={e => handleChange('drain_duration_days', parseIntOrNull(e.target.value))}
                className={inputCls}
              />
            </div>

            <div>
              <label className={labelCls}>Postop Komplikasyon</label>
              <BoolSelect
                value={Boolean(formData.postop_complication)}
                onChange={v => handleChange('postop_complication', Boolean(v))}
                allowEmpty={false}
              />
            </div>

            <div>
              <label className={labelCls}>Clavien-Dindo</label>
              <select
                value={formData.clavien_dindo || 'Yok'}
                onChange={e => handleChange('clavien_dindo', e.target.value)}
                className={inputCls}
              >
                {CLAVIEN_DINDO_OPTIONS.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className={labelCls}>Anastomoz Kaçağı</label>
              <BoolSelect
                value={Boolean(formData.anastomotic_leak)}
                onChange={v => handleChange('anastomotic_leak', Boolean(v))}
                allowEmpty={false}
              />
            </div>

            <div>
              <label className={labelCls}>Anastomoz Darlığı</label>
              <BoolSelect
                value={Boolean(formData.anastomotic_stricture)}
                onChange={v => handleChange('anastomotic_stricture', Boolean(v))}
                allowEmpty={false}
              />
            </div>
          </div>
        )}

        {/* 5. PATOLOJİ (1. AY) */}
        {activeTab === 'pathology' && (
          <div className="space-y-6">
            <div className="p-4 bg-purple-50 border border-purple-200 rounded-xl text-xs font-bold text-purple-900">
              1. ay kontrolünde yalnızca patoloji değerlendirilir. Fonksiyonel anketler (ped, ICIQ-SF, IPSS, IIEF-5) 3., 6. ve 12. ayda girilir.
            </div>

            {formData.pathology && (
              <div className="p-4 bg-amber-50 border border-amber-300 rounded-xl space-y-2">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                    <Lock size={14} /> Eski serbest metin patoloji (salt okunur):{' '}
                    <span className="font-mono bg-white px-2 py-0.5 rounded border border-amber-200">
                      {formData.pathology}
                    </span>
                  </p>
                  <button
                    type="button"
                    onClick={handleApplyPathologyParse}
                    className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[11px] font-black inline-flex items-center gap-1 shrink-0"
                  >
                    <Sparkles size={13} /> Yeni Alanlara Ayrıştır
                  </button>
                </div>
                {parseFeedback && (
                  <ul className="text-[11px] font-semibold text-amber-950 list-disc pl-5">
                    {parseFeedback.map((m, idx) => (
                      <li key={idx}>{m}</li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              <div>
                <label className={labelCls}>pT Evresi</label>
                <select
                  value={formData.pt_stage || ''}
                  onChange={e => handleChange('pt_stage', e.target.value)}
                  className={inputCls}
                >
                  <option value="">Seçiniz...</option>
                  {PT_STAGE_OPTIONS.map(t => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelCls}>Patolojik ISUP (1–5)</label>
                <input
                  type="number"
                  min={1}
                  max={5}
                  step={1}
                  placeholder="1–5"
                  value={formData.pathology_isup ?? ''}
                  onChange={e => handleChange('pathology_isup', parseIntOrNull(e.target.value))}
                  className={inputCls}
                />
                {renderIssue('pathology_isup')}
              </div>

              <div>
                <label className={labelCls}>Cerrahi Sınır</label>
                <select
                  value={formData.surgical_margin || ''}
                  onChange={e => handleChange('surgical_margin', e.target.value)}
                  className={inputCls}
                >
                  <option value="">Seçiniz...</option>
                  {SURGICAL_MARGIN_OPTIONS.map(m => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelCls}>pN</label>
                <select
                  value={formData.pn_stage || ''}
                  onChange={e => handleChange('pn_stage', e.target.value)}
                  className={inputCls}
                >
                  <option value="">Seçiniz...</option>
                  {PN_STAGE_OPTIONS.map(n => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelCls}>Ekstraprostatik Yayılım (EPE)</label>
                <BoolSelect
                  value={formData.extraprostatic_extension}
                  onChange={v => handleChange('extraprostatic_extension', v)}
                />
              </div>

              <div>
                <label className={labelCls}>Seminal Vezikül İnvazyonu (SVI)</label>
                <BoolSelect
                  value={formData.seminal_vesicle_invasion}
                  onChange={v => handleChange('seminal_vesicle_invasion', v)}
                />
              </div>

              <div>
                <label className={labelCls}>Çıkarılan Lenf Nodu Sayısı</label>
                <input
                  type="number"
                  min={0}
                  step={1}
                  value={formData.lymph_nodes_removed ?? ''}
                  onChange={e => handleChange('lymph_nodes_removed', parseIntOrNull(e.target.value))}
                  className={inputCls}
                />
              </div>

              {formData.lymph_node_postop && (
                <div>
                  <label className={labelCls}>Eski Lenf Nodu (Salt Okunur)</label>
                  <input type="text" readOnly value={formData.lymph_node_postop} className={readonlyCls} />
                </div>
              )}
            </div>

            {/* Pozitif sınır lokalizasyonu (çoklu seçim) */}
            <div className="p-5 bg-slate-50 rounded-2xl border border-slate-200 space-y-3">
              <label className={labelCls}>Pozitif Cerrahi Sınır Lokalizasyonu (Çoklu Seçim)</label>
              <div className="flex flex-wrap gap-4">
                {PSM_LOCATION_OPTIONS.map(loc => {
                  const checked = Array.isArray(formData.psm_locations) && formData.psm_locations.includes(loc);
                  return (
                    <label
                      key={loc}
                      className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border-2 text-xs font-bold cursor-pointer transition-all ${
                        checked
                          ? 'bg-blue-50 border-blue-500 text-blue-900'
                          : 'bg-white border-slate-200 text-slate-700 hover:border-slate-300'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => handleTogglePSM(loc)}
                        className="w-4 h-4 accent-blue-600"
                      />
                      {loc}
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Eski 1. ay fonksiyonel verisi varsa salt okunur */}
            {hasLegacy1m && (
              <div className="p-4 bg-slate-100 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 space-y-1">
                <p className="font-black text-slate-800 flex items-center gap-1.5">
                  <Lock size={13} /> Eski 1. Ay Kayıtları (Salt Okunur Arşiv)
                </p>
                <div className="flex flex-wrap gap-4 mt-1">
                  {formData.ipss_1m !== null && formData.ipss_1m !== undefined && (
                    <span>Eski 1. ay IPSS: <strong>{formData.ipss_1m}</strong></span>
                  )}
                  {formData.iief_1m !== null && formData.iief_1m !== undefined && (
                    <span>Eski 1. ay IIEF-5: <strong>{formData.iief_1m}</strong></span>
                  )}
                  {legacy1mInc && (
                    <span>
                      <code>eski_incontinence_1m</code>: <strong>{legacy1mInc}</strong>
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 6. TAKİP VİZİTLERİ */}
        {activeTab === 'followup' && (
          <div className="space-y-6">
            {/* 1. Ay yönlendirme bandı */}
            <div className="p-4 bg-purple-50 border border-purple-200 rounded-xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs font-bold text-purple-900">
                <strong>1. Ay Kontrolü:</strong> Protokole göre 1. ayda yalnızca patoloji değerlendirilir.
                {hasLegacy1m && (
                  <span className="block mt-1 text-slate-700 font-semibold">
                    Eski 1. ay verisi (salt okunur): IPSS {formData.ipss_1m ?? '-'} · IIEF-5 {formData.iief_1m ?? '-'} ·{' '}
                    <code>eski_incontinence_1m</code>: {legacy1mInc || '-'}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('pathology')}
                className="px-3.5 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-xl text-xs font-black inline-flex items-center gap-1.5 shrink-0"
              >
                Patoloji (1. ay) Sekmesine Git <ArrowRight size={14} />
              </button>
            </div>

            {/* İlk kuru tarih */}
            <div className="p-5 bg-emerald-50 border-2 border-emerald-200 rounded-2xl grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
              <div>
                <label className={labelCls}>İlk Kuru Tarih (ilk_kuru_tarih — 0 ped&apos;e geçilen tarih)</label>
                <input
                  type="date"
                  value={formData.first_dry_date || ''}
                  onChange={e => handleChange('first_dry_date', e.target.value)}
                  className={inputCls}
                />
                {renderIssue('first_dry_date')}
              </div>
              <div>
                <label className={labelCls}>Kontinansa Ulaşma Süresi (Otomatik)</label>
                <input
                  type="text"
                  readOnly
                  value={computedTimeToDry !== null ? `${computedTimeToDry} gün` : '-'}
                  className={readonlyCls}
                />
              </div>
            </div>

            {/* Kateter viziti: yalnızca tarih ve ped sayısı */}
            <div className="p-5 bg-slate-50 rounded-2xl border-2 border-slate-200 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-3">
                <h3 className="text-sm font-black uppercase tracking-wider text-blue-800">Kateter Çekimi Viziti</h3>
                {renderContinenceBadges(formData.pad_cath)}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className={labelCls}>Vizit Tarihi</label>
                  <input
                    type="date"
                    value={formData.visit_date_cath || ''}
                    onChange={e => handleChange('visit_date_cath', e.target.value)}
                    className={inputCls}
                  />
                  {renderIssue('visit_date_cath')}
                </div>
                <div>
                  <label className={labelCls}>Günlük Ped Sayısı (0–10)</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={1}
                    placeholder="0–10"
                    value={formData.pad_cath ?? ''}
                    onChange={e => handleChange('pad_cath', parseIntOrNull(e.target.value))}
                    className={inputCls}
                  />
                  {renderIssue('pad_cath')}
                </div>
              </div>
            </div>

            {renderVisitBlock('3m', '3. Ay Viziti (Birincil Sonlanım)')}
            {renderVisitBlock('6m', '6. Ay Viziti')}
            {renderVisitBlock('12m', '12. Ay Viziti')}
          </div>
        )}

        {/* 7. ONKOLOJİK TAKİP */}
        {activeTab === 'oncology' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
              <div>
                <label className={labelCls}>Adjuvan / Kurtarma Tedavisi</label>
                <select
                  value={formData.adjuvant_treatment || 'Yok'}
                  onChange={e => handleChange('adjuvant_treatment', e.target.value)}
                  className={inputCls}
                >
                  {ADJUVANT_OPTIONS.map(a => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className={labelCls}>Biyokimyasal Nüks (BCR)</label>
                <BoolSelect
                  value={Boolean(formData.bcr)}
                  onChange={v => handleChange('bcr', Boolean(v))}
                  allowEmpty={false}
                />
                <p className="text-[10px] text-slate-500 font-semibold mt-1">
                  Tanım: PSA &gt;0,2 ng/mL (tekrarlanan ölçümle doğrulanmış)
                </p>
              </div>

              <div>
                <label className={labelCls}>BCR Tarihi</label>
                <input
                  type="date"
                  value={formData.bcr_date || ''}
                  onChange={e => handleChange('bcr_date', e.target.value)}
                  className={inputCls}
                />
                {renderIssue('bcr_date')}
              </div>

              <div>
                <label className={labelCls}>Son Takip Tarihi</label>
                <input
                  type="date"
                  value={formData.last_followup_date || ''}
                  onChange={e => handleChange('last_followup_date', e.target.value)}
                  className={inputCls}
                />
                {renderIssue('last_followup_date')}
              </div>
            </div>

            {formData.postop_psa !== null && formData.postop_psa !== undefined && (
              <div className="p-4 bg-slate-100 border border-slate-300 rounded-xl text-xs font-bold text-slate-700 flex items-center gap-2">
                <Lock size={14} /> Eski Postop PSA kaydı (salt okunur): <strong>{formData.postop_psa} ng/mL</strong>
              </div>
            )}

            <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs font-bold text-blue-900 flex items-center gap-2">
              <CheckCircle2 size={15} /> Dönemlik PSA ölçümleri (3., 6., 12. ay) <strong>Takip</strong> sekmesindeki ilgili vizit bloklarından girilir.
            </div>
          </div>
        )}
      </form>
    </div>
  );
}
