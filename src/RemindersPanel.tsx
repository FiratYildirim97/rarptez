import React, { useState } from 'react';
import {
  Patient,
  PT_STAGE_OPTIONS,
  SURGICAL_MARGIN_OPTIONS,
  VISIT_MODE_OPTIONS
} from './types';
import { getWhatsAppLink } from './utils';
import {
  calcCompleteContinence,
  calcSocialContinence,
  diffDaysBetween,
  getDaysSinceOp,
  getPatientOpDate,
  getTechnique,
  normalizeSurgicalMargin
} from './protocolUtils';
import { supabase } from './supabaseClient';
import {
  AlertCircle,
  Clock,
  Search,
  Microscope,
  MessageSquare,
  PlusCircle,
  ChevronDown,
  ChevronUp,
  X
} from 'lucide-react';

interface RemindersPanelProps {
  patients: Patient[];
  onPatientUpdated: () => void;
}

type PeriodKey = 'cath' | '1m' | '3m' | '6m' | '12m';

export interface ReminderItem {
  patient: Patient;
  period: PeriodKey;
  periodLabel: string;
  daysPassed: number;
  status: 'DUE' | 'OVERDUE' | 'DONE';
}

interface ControlForm {
  // 1m pathology
  pt_stage: string;
  pathology_isup: string;
  surgical_margin: string;
  lymph_nodes_removed: string;
  // cath / 3m / 6m / 12m
  visit_date: string;
  visit_mode: string;
  pad: string;
  iciq: string;
  ipss: string;
  iief: string;
  pde5: string;
  psa: string;
}

const emptyForm: ControlForm = {
  pt_stage: '',
  pathology_isup: '',
  surgical_margin: '',
  lymph_nodes_removed: '',
  visit_date: '',
  visit_mode: '',
  pad: '',
  iciq: '',
  ipss: '',
  iief: '',
  pde5: '',
  psa: ''
};

export default function RemindersPanel({ patients, onPatientUpdated }: RemindersPanelProps) {
  const [selectedPeriod, setSelectedPeriod] = useState<'ALL' | PeriodKey>('ALL');
  const [searchTerm, setSearchTerm] = useState('');
  const [expandedRow, setExpandedRow] = useState<string | null>(null);
  const [controlModal, setControlModal] = useState<{ reminder: ReminderItem } | null>(null);
  const [controlForm, setControlForm] = useState<ControlForm>(emptyForm);
  const [saving, setSaving] = useState(false);

  const getReminders = (): ReminderItem[] => {
    const items: ReminderItem[] = [];

    patients.forEach(p => {
      if (p.included === false) return;

      const daysPassed = getDaysSinceOp(p);
      if (daysPassed === null || daysPassed < 0) return;

      // Kateter çekimi (7-21. gün) -> Tamamlandı ölçütü: pad_cath girilmiş olması
      if (daysPassed >= 7 && daysPassed <= 21) {
        const done = p.pad_cath !== null && p.pad_cath !== undefined;
        items.push({
          patient: p,
          period: 'cath',
          periodLabel: 'Kateter Çekimi',
          daysPassed,
          status: done ? 'DONE' : daysPassed > 14 ? 'OVERDUE' : 'DUE'
        });
      }

      // 1. Ay Patoloji (15-75. gün) -> Tamamlandı ölçütü: cerrahi sınır girilmiş olması
      if (daysPassed >= 15 && daysPassed <= 75) {
        const done = normalizeSurgicalMargin(p.surgical_margin) !== '';
        items.push({
          patient: p,
          period: '1m',
          periodLabel: '1. Ay Patoloji',
          daysPassed,
          status: done ? 'DONE' : daysPassed > 45 ? 'OVERDUE' : 'DUE'
        });
      }

      // 3. Ay Kontrolü (80-140. gün) -> Tamamlandı ölçütü: pad_3m girilmiş olması
      if (daysPassed >= 80 && daysPassed <= 140) {
        const done = p.pad_3m !== null && p.pad_3m !== undefined;
        items.push({
          patient: p,
          period: '3m',
          periodLabel: '3. Ay Kontrolü',
          daysPassed,
          status: done ? 'DONE' : daysPassed > 105 ? 'OVERDUE' : 'DUE'
        });
      }

      // 6. Ay Kontrolü (160-230. gün) -> Tamamlandı ölçütü: pad_6m girilmiş olması
      if (daysPassed >= 160 && daysPassed <= 230) {
        const done = p.pad_6m !== null && p.pad_6m !== undefined;
        items.push({
          patient: p,
          period: '6m',
          periodLabel: '6. Ay Kontrolü',
          daysPassed,
          status: done ? 'DONE' : daysPassed > 195 ? 'OVERDUE' : 'DUE'
        });
      }

      // 12. Ay Kontrolü (340-420. gün) -> Tamamlandı ölçütü: pad_12m girilmiş olması
      if (daysPassed >= 340 && daysPassed <= 420) {
        const done = p.pad_12m !== null && p.pad_12m !== undefined;
        items.push({
          patient: p,
          period: '12m',
          periodLabel: '12. Ay Kontrolü',
          daysPassed,
          status: done ? 'DONE' : daysPassed > 380 ? 'OVERDUE' : 'DUE'
        });
      }
    });

    return items;
  };

  const reminders = getReminders();
  const activeReminders = reminders.filter(r => r.status !== 'DONE');

  const filteredReminders = activeReminders.filter(r => {
    const matchesPeriod = selectedPeriod === 'ALL' || r.period === selectedPeriod;
    const term = searchTerm.toLowerCase();
    const matchesSearch =
      !term ||
      (r.patient.patient_name && r.patient.patient_name.toLowerCase().includes(term)) ||
      (r.patient.study_id && r.patient.study_id.toLowerCase().includes(term)) ||
      (r.patient.protocol && String(r.patient.protocol).toLowerCase().includes(term)) ||
      (r.patient.phone && String(r.patient.phone).includes(term));
    return matchesPeriod && matchesSearch;
  });

  const dueCount = reminders.filter(r => r.status === 'DUE').length;
  const overdueCount = reminders.filter(r => r.status === 'OVERDUE').length;

  const openControlModal = (reminder: ReminderItem) => {
    const p = reminder.patient;
    const period = reminder.period;
    const todayIso = new Date().toISOString().split('T')[0];

    if (period === '1m') {
      setControlForm({
        ...emptyForm,
        pt_stage: p.pt_stage || '',
        pathology_isup: p.pathology_isup !== null && p.pathology_isup !== undefined ? String(p.pathology_isup) : '',
        surgical_margin: normalizeSurgicalMargin(p.surgical_margin),
        lymph_nodes_removed:
          p.lymph_nodes_removed !== null && p.lymph_nodes_removed !== undefined ? String(p.lymph_nodes_removed) : ''
      });
    } else if (period === 'cath') {
      setControlForm({
        ...emptyForm,
        visit_date: p.visit_date_cath || todayIso,
        pad: p.pad_cath !== null && p.pad_cath !== undefined ? String(p.pad_cath) : ''
      });
    } else {
      const pde5Val = p[`pde5_${period}` as keyof Patient];
      setControlForm({
        ...emptyForm,
        visit_date: (p[`visit_date_${period}` as keyof Patient] as string) || todayIso,
        visit_mode: (p[`visit_mode_${period}` as keyof Patient] as string) || '',
        pad: p[`pad_${period}` as keyof Patient] !== null && p[`pad_${period}` as keyof Patient] !== undefined ? String(p[`pad_${period}` as keyof Patient]) : '',
        iciq: p[`iciq_${period}` as keyof Patient] !== null && p[`iciq_${period}` as keyof Patient] !== undefined ? String(p[`iciq_${period}` as keyof Patient]) : '',
        ipss: p[`ipss_${period}` as keyof Patient] !== null && p[`ipss_${period}` as keyof Patient] !== undefined ? String(p[`ipss_${period}` as keyof Patient]) : '',
        iief: p[`iief_${period}` as keyof Patient] !== null && p[`iief_${period}` as keyof Patient] !== undefined ? String(p[`iief_${period}` as keyof Patient]) : '',
        pde5: pde5Val === true ? '1' : pde5Val === false ? '0' : '',
        psa: p[`psa_${period}` as keyof Patient] !== null && p[`psa_${period}` as keyof Patient] !== undefined ? String(p[`psa_${period}` as keyof Patient]) : ''
      });
    }
    setControlModal({ reminder });
  };

  const handleSaveControl = async () => {
    if (!controlModal) return;
    const { reminder } = controlModal;
    const p = reminder.patient;
    const period = reminder.period;
    const opDateStr = getPatientOpDate(p);

    const errors: string[] = [];
    const checkInt = (raw: string, label: string, min: number, max: number) => {
      if (raw === '') return;
      const n = Number(raw);
      if (isNaN(n) || !Number.isInteger(n) || n < min || n > max) {
        errors.push(`${label} ${min}–${max} arasında tam sayı olmalıdır.`);
      }
    };

    const updates: Record<string, any> = {};

    if (period === '1m') {
      checkInt(controlForm.pathology_isup, 'Patolojik ISUP', 1, 5);
      if (controlForm.pt_stage !== '') updates.pt_stage = controlForm.pt_stage;
      if (controlForm.pathology_isup !== '') updates.pathology_isup = Number(controlForm.pathology_isup);
      if (controlForm.surgical_margin !== '') updates.surgical_margin = controlForm.surgical_margin;
      if (controlForm.lymph_nodes_removed !== '') updates.lymph_nodes_removed = Number(controlForm.lymph_nodes_removed);
    } else if (period === 'cath') {
      checkInt(controlForm.pad, 'Günlük ped sayısı', 0, 10);
      if (opDateStr && controlForm.visit_date) {
        const d = diffDaysBetween(opDateStr, controlForm.visit_date);
        if (d !== null && d < 0) errors.push(`Vizit tarihi ameliyat tarihinden (${opDateStr}) önce olamaz.`);
      }
      if (controlForm.visit_date !== '') updates.visit_date_cath = controlForm.visit_date;
      if (controlForm.pad !== '') updates.pad_cath = Number(controlForm.pad);
    } else {
      checkInt(controlForm.pad, 'Günlük ped sayısı', 0, 10);
      checkInt(controlForm.iciq, 'ICIQ-SF', 0, 21);
      checkInt(controlForm.ipss, 'IPSS', 0, 35);
      checkInt(controlForm.iief, 'IIEF-5', 5, 25);
      if (opDateStr && controlForm.visit_date) {
        const d = diffDaysBetween(opDateStr, controlForm.visit_date);
        if (d !== null && d < 0) errors.push(`Vizit tarihi ameliyat tarihinden (${opDateStr}) önce olamaz.`);
      }
      if (controlForm.visit_date !== '') updates[`visit_date_${period}`] = controlForm.visit_date;
      if (controlForm.visit_mode !== '') updates[`visit_mode_${period}`] = controlForm.visit_mode;
      if (controlForm.pad !== '') updates[`pad_${period}`] = Number(controlForm.pad);
      if (controlForm.iciq !== '') updates[`iciq_${period}`] = Number(controlForm.iciq);
      if (controlForm.ipss !== '') updates[`ipss_${period}`] = Number(controlForm.ipss);
      if (controlForm.iief !== '') updates[`iief_${period}`] = Number(controlForm.iief);
      if (controlForm.pde5 !== '') updates[`pde5_${period}`] = controlForm.pde5 === '1';
      if (controlForm.psa !== '') updates[`psa_${period}`] = Number(controlForm.psa);
    }

    if (errors.length > 0) {
      alert(errors.join('\n'));
      return;
    }

    setSaving(true);
    const { error } = await supabase
      .from('patients')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', p.id);

    setSaving(false);

    if (error) {
      alert('Kayıt hatası: ' + error.message);
    } else {
      setControlModal(null);
      onPatientUpdated();
    }
  };

  return (
    <div className="space-y-6 text-slate-900">
      {/* Header Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-amber-500 text-white p-6 rounded-2xl shadow-xl flex items-center justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-amber-100">Kontrol / Patoloji Zamanı Geldi</p>
            <h3 className="text-3xl font-black mt-1">{dueCount} Kayıt</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center">
            <Clock size={26} />
          </div>
        </div>

        <div className="bg-rose-600 text-white p-6 rounded-2xl shadow-xl flex items-center justify-between">
          <div>
            <p className="text-xs font-black uppercase tracking-wider text-rose-100">Günü Geçmiş / Eksik</p>
            <h3 className="text-3xl font-black mt-1">{overdueCount} Kayıt</h3>
          </div>
          <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center">
            <AlertCircle size={26} />
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="bg-white p-6 rounded-2xl shadow-xl border border-slate-200 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {[
            { key: 'ALL', label: `Tümü (${activeReminders.length})`, color: 'bg-slate-900' },
            { key: 'cath', label: 'Kateter (7–21 g)', color: 'bg-cyan-600' },
            { key: '1m', label: '1. Ay Patoloji (15–75 g)', color: 'bg-purple-600', icon: <Microscope size={14} /> },
            { key: '3m', label: '3. Ay (80–140 g)', color: 'bg-blue-600' },
            { key: '6m', label: '6. Ay (160–230 g)', color: 'bg-blue-600' },
            { key: '12m', label: '12. Ay (340–420 g)', color: 'bg-blue-600' }
          ].map(({ key, label, color, icon }) => (
            <button
              key={key}
              onClick={() => setSelectedPeriod(key as any)}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 ${
                selectedPeriod === key
                  ? `${color} text-white shadow-md`
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-300'
              }`}
            >
              {icon} {label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 xl:max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
          <input
            type="text"
            placeholder="Hasta, Study ID, protokol ara..."
            value={searchTerm}
            onChange={e => setSearchTerm(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border-2 border-slate-300 bg-white text-slate-900 font-bold focus:border-blue-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white uppercase text-[11px] tracking-wider font-black">
                <th className="px-4 py-4">Durum</th>
                <th className="px-4 py-4">Hasta</th>
                <th className="px-4 py-4">Teknik & Cerrah</th>
                <th className="px-4 py-4">Kontrol Türü</th>
                <th className="px-4 py-4">Geçen Gün</th>
                <th className="px-4 py-4 text-center">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-bold text-slate-900">
              {filteredReminders.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-slate-500 font-bold">
                    Bu dönemde bekleyen kontrol bulunmamaktadır.
                  </td>
                </tr>
              ) : (
                filteredReminders.map(r => {
                  const rowKey = `${r.patient.id}-${r.period}`;
                  const isExpanded = expandedRow === rowKey;
                  const waLink = getWhatsAppLink(r.patient.phone, r.patient.patient_name, r.patient.surgeon);
                  const tech = getTechnique(r.patient);

                  return (
                    <React.Fragment key={rowKey}>
                      <tr className={`hover:bg-blue-50/60 transition-colors border-b border-slate-100 ${isExpanded ? 'bg-blue-50' : ''}`}>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex items-center px-3 py-1 rounded-md text-[11px] font-black ${
                              r.status === 'OVERDUE'
                                ? 'bg-rose-100 text-rose-900 border border-rose-300'
                                : 'bg-amber-100 text-amber-900 border border-amber-300'
                            }`}
                          >
                            {r.status === 'OVERDUE' ? 'Günü Geçti' : 'Kontrol Zamanı'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 font-black text-slate-900">
                          {r.patient.patient_name}
                          <span className="block text-[10px] text-slate-500 font-mono font-normal">
                            {r.patient.study_id ? `${r.patient.study_id} | ` : ''}
                            Protokol: {r.patient.protocol || '-'} | Tel: {r.patient.phone || '-'}
                          </span>
                        </td>
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold mr-2 ${
                              tech === 'HOOD' ? 'bg-blue-100 text-blue-900' : 'bg-emerald-100 text-emerald-900'
                            }`}
                          >
                            {tech}
                          </span>
                          <span className="text-slate-700 font-extrabold">{r.patient.surgeon || 'FK'}</span>
                        </td>
                        <td className="px-4 py-3.5 font-black text-purple-900">
                          <span className="flex items-center gap-1.5">
                            {r.period === '1m' && <Microscope size={14} className="text-purple-600" />}
                            {r.periodLabel}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-slate-700">{r.daysPassed} gün</td>
                        <td className="px-4 py-3.5">
                          <div className="flex items-center justify-center gap-2">
                            {r.patient.phone && waLink && (
                              <a
                                href={waLink}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-black rounded-lg inline-flex items-center gap-1 transition-all"
                              >
                                <MessageSquare size={13} /> WA
                              </a>
                            )}
                            <button
                              onClick={() => openControlModal(r)}
                              className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black rounded-lg inline-flex items-center gap-1 transition-all"
                            >
                              <PlusCircle size={13} /> Kontrol Ekle
                            </button>
                            <button
                              onClick={() => setExpandedRow(isExpanded ? null : rowKey)}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-black rounded-lg inline-flex items-center gap-1 border border-slate-300 transition-all"
                            >
                              {isExpanded ? <ChevronUp size={13} /> : <ChevronDown size={13} />} Detay
                            </button>
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="bg-blue-50/80">
                          <td colSpan={6} className="px-6 py-4">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                              <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
                                <p className="text-[10px] font-black text-slate-500 uppercase mb-2">Ameliyat & Preop</p>
                                <p><span className="text-slate-500">Op. Tarihi:</span> <strong>{getPatientOpDate(r.patient) || '-'}</strong></p>
                                <p><span className="text-slate-500">Yaş / BMI:</span> <strong>{r.patient.age ?? '-'} / {r.patient.bmi ?? '-'}</strong></p>
                                <p><span className="text-slate-500">Preop PSA:</span> <strong>{r.patient.psa_preop ?? '-'}</strong></p>
                                <p><span className="text-slate-500">Preop IPSS / IIEF-5:</span> <strong>{r.patient.ipss_preop ?? '-'} / {r.patient.iief_preop ?? '-'}</strong></p>
                              </div>

                              <div className="bg-white rounded-xl p-4 border border-slate-200 shadow-sm">
                                <p className="text-[10px] font-black text-slate-500 uppercase mb-2">Patoloji</p>
                                <p><span className="text-slate-500">pT:</span> <strong>{r.patient.pt_stage || '-'}</strong></p>
                                <p><span className="text-slate-500">Pat. ISUP:</span> <strong>{r.patient.pathology_isup ?? '-'}</strong></p>
                                <p><span className="text-slate-500">Cerrahi Sınır:</span> <strong>{normalizeSurgicalMargin(r.patient.surgical_margin) || '-'}</strong></p>
                                {r.patient.pathology && (
                                  <p className="text-[11px] text-slate-500 mt-1">Eski metin: {r.patient.pathology}</p>
                                )}
                              </div>

                              <div className="bg-blue-100 rounded-xl p-4 border border-blue-300 shadow-sm">
                                <p className="text-[10px] font-black text-blue-700 uppercase mb-2">Tamamlanma Ölçütü</p>
                                {r.period === '1m' ? (
                                  <p className="text-slate-800">
                                    1. ay patoloji için <strong>cerrahi sınır</strong> girilmiş olması gerekir.
                                  </p>
                                ) : (
                                  <p className="text-slate-800">
                                    Bu vizit için <strong>günlük ped sayısı</strong> girilmiş olması gerekir.
                                  </p>
                                )}
                                <button
                                  onClick={() => openControlModal(r)}
                                  className="mt-3 w-full px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-black rounded-lg flex items-center justify-center gap-1"
                                >
                                  <PlusCircle size={13} /> Değer Gir / Güncelle
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Control Entry Modal */}
      {controlModal && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border-2 border-blue-300 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-black text-slate-900">{controlModal.reminder.periodLabel}</h3>
                <p className="text-xs text-slate-500 font-bold mt-0.5">{controlModal.reminder.patient.patient_name}</p>
              </div>
              <button onClick={() => setControlModal(null)} className="p-2 rounded-xl hover:bg-slate-100 text-slate-500">
                <X size={18} />
              </button>
            </div>

            {controlModal.reminder.period === '1m' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">pT Evresi</label>
                  <select
                    value={controlForm.pt_stage}
                    onChange={e => setControlForm(f => ({ ...f, pt_stage: e.target.value }))}
                    className="w-full px-3 py-2.5 border-2 border-slate-300 rounded-xl text-sm font-bold focus:border-blue-600 focus:outline-none"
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
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">Patolojik ISUP (1–5)</label>
                  <input
                    type="number"
                    min={1}
                    max={5}
                    value={controlForm.pathology_isup}
                    onChange={e => setControlForm(f => ({ ...f, pathology_isup: e.target.value }))}
                    className="w-full px-3 py-2.5 border-2 border-slate-300 rounded-xl text-sm font-bold focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">Cerrahi Sınır *</label>
                  <select
                    value={controlForm.surgical_margin}
                    onChange={e => setControlForm(f => ({ ...f, surgical_margin: e.target.value }))}
                    className="w-full px-3 py-2.5 border-2 border-slate-300 rounded-xl text-sm font-bold focus:border-blue-600 focus:outline-none"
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
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">Çıkarılan Lenf Nodu Sayısı</label>
                  <input
                    type="number"
                    min={0}
                    value={controlForm.lymph_nodes_removed}
                    onChange={e => setControlForm(f => ({ ...f, lymph_nodes_removed: e.target.value }))}
                    className="w-full px-3 py-2.5 border-2 border-slate-300 rounded-xl text-sm font-bold focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            ) : controlModal.reminder.period === 'cath' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">Vizit Tarihi</label>
                  <input
                    type="date"
                    value={controlForm.visit_date}
                    onChange={e => setControlForm(f => ({ ...f, visit_date: e.target.value }))}
                    className="w-full px-3 py-2.5 border-2 border-slate-300 rounded-xl text-sm font-bold focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">Günlük Ped Sayısı (0–10) *</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={1}
                    value={controlForm.pad}
                    onChange={e => setControlForm(f => ({ ...f, pad: e.target.value }))}
                    className="w-full px-3 py-2.5 border-2 border-slate-300 rounded-xl text-sm font-bold focus:border-blue-600 focus:outline-none"
                  />
                  {controlForm.pad !== '' && !isNaN(Number(controlForm.pad)) && (
                    <p className="text-[11px] font-bold text-slate-600 mt-1.5">
                      Tam kontinans: <strong>{calcCompleteContinence(Number(controlForm.pad)) ? 'Evet' : 'Hayır'}</strong> ·
                      Sosyal kontinans: <strong>{calcSocialContinence(Number(controlForm.pad)) ? 'Evet' : 'Hayır'}</strong>
                    </p>
                  )}
                </div>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">Vizit Tarihi</label>
                  <input
                    type="date"
                    value={controlForm.visit_date}
                    onChange={e => setControlForm(f => ({ ...f, visit_date: e.target.value }))}
                    className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl text-xs font-bold focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">Değerlendirme</label>
                  <select
                    value={controlForm.visit_mode}
                    onChange={e => setControlForm(f => ({ ...f, visit_mode: e.target.value }))}
                    className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl text-xs font-bold focus:border-blue-600 focus:outline-none"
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
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">Ped (0–10) *</label>
                  <input
                    type="number"
                    min={0}
                    max={10}
                    step={1}
                    value={controlForm.pad}
                    onChange={e => setControlForm(f => ({ ...f, pad: e.target.value }))}
                    className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl text-xs font-bold focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">ICIQ-SF (0–21)</label>
                  <input
                    type="number"
                    min={0}
                    max={21}
                    step={1}
                    value={controlForm.iciq}
                    onChange={e => setControlForm(f => ({ ...f, iciq: e.target.value }))}
                    className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl text-xs font-bold focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">IPSS (0–35)</label>
                  <input
                    type="number"
                    min={0}
                    max={35}
                    step={1}
                    value={controlForm.ipss}
                    onChange={e => setControlForm(f => ({ ...f, ipss: e.target.value }))}
                    className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl text-xs font-bold focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">IIEF-5 (5–25)</label>
                  <input
                    type="number"
                    min={5}
                    max={25}
                    step={1}
                    value={controlForm.iief}
                    onChange={e => setControlForm(f => ({ ...f, iief: e.target.value }))}
                    className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl text-xs font-bold focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">PDE5 İnhibitörü</label>
                  <select
                    value={controlForm.pde5}
                    onChange={e => setControlForm(f => ({ ...f, pde5: e.target.value }))}
                    className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl text-xs font-bold focus:border-blue-600 focus:outline-none"
                  >
                    <option value="">Seçiniz...</option>
                    <option value="1">Evet</option>
                    <option value="0">Hayır</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 mb-1">PSA (ng/mL)</label>
                  <input
                    type="number"
                    step="0.001"
                    min={0}
                    value={controlForm.psa}
                    onChange={e => setControlForm(f => ({ ...f, psa: e.target.value }))}
                    className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl text-xs font-bold focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            )}

            <div className="flex gap-3 pt-3 border-t border-slate-200">
              <button
                onClick={() => setControlModal(null)}
                className="flex-1 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl text-xs font-black"
              >
                İptal
              </button>
              <button
                onClick={handleSaveControl}
                disabled={saving}
                className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black shadow-md disabled:opacity-60"
              >
                {saving ? 'Kaydediliyor...' : 'Kaydet'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
