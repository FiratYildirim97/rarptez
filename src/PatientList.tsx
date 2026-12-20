import React, { useState } from 'react';
import { Patient } from './types';
import { getWhatsAppLink } from './utils';
import {
  calcCompleteContinence,
  calcSocialContinence,
  getLegacyIncontinence,
  getMissingDataReasons,
  getPatientOpDate,
  getTechnique,
  hasMissingPrimaryData,
  normalizeDamico,
  normalizeSurgicalMargin
} from './protocolUtils';
import PatientReport from './PatientReport';
import {
  Search,
  Edit,
  Trash2,
  UserPlus,
  Eye,
  X,
  MessageSquare,
  FileText,
  AlertTriangle
} from 'lucide-react';

interface PatientListProps {
  patients: Patient[];
  onEdit: (patient: Patient) => void;
  onDelete: (id: string) => void;
  onAddNew: () => void;
}

export default function PatientList({ patients, onEdit, onDelete, onAddNew }: PatientListProps) {
  const [searchTerm, setSearchTerm] = useState('');
  const [groupFilter, setGroupFilter] = useState<'ALL' | 'HOOD' | 'STANDART'>('ALL');
  const [periodFilter, setPeriodFilter] = useState<'ALL' | 'Retrospektif' | 'Prospektif'>('ALL');
  const [includedFilter, setIncludedFilter] = useState<'ALL' | 'INCLUDED' | 'EXCLUDED'>('ALL');
  const [missingOnly, setMissingOnly] = useState(false);
  const [opDateSort, setOpDateSort] = useState<'desc' | 'asc'>('desc');

  const [selectedPatient, setSelectedPatient] = useState<Patient | null>(null);
  const [reportPatient, setReportPatient] = useState<Patient | null>(null);

  const filteredPatients = patients
    .filter(p => {
      const tech = getTechnique(p);
      const matchesGroup = groupFilter === 'ALL' || tech === groupFilter;
      const matchesPeriod = periodFilter === 'ALL' || (p.data_period || 'Retrospektif') === periodFilter;
      const isIncluded = p.included !== false;
      const matchesIncluded =
        includedFilter === 'ALL' ||
        (includedFilter === 'INCLUDED' && isIncluded) ||
        (includedFilter === 'EXCLUDED' && !isIncluded);
      const matchesMissing = !missingOnly || hasMissingPrimaryData(p);

      const term = searchTerm.toLowerCase();
      const matchesSearch =
        !term ||
        (p.patient_name && p.patient_name.toLowerCase().includes(term)) ||
        (p.study_id && p.study_id.toLowerCase().includes(term)) ||
        (p.protocol && String(p.protocol).toLowerCase().includes(term)) ||
        (p.surgeon && p.surgeon.toLowerCase().includes(term)) ||
        (p.phone && String(p.phone).includes(term));

      return matchesGroup && matchesPeriod && matchesIncluded && matchesMissing && matchesSearch;
    })
    .sort((a, b) => {
      const da = getPatientOpDate(a);
      const db = getPatientOpDate(b);
      if (!da && !db) return 0;
      if (!da) return 1;
      if (!db) return -1;
      return opDateSort === 'desc' ? db.localeCompare(da) : da.localeCompare(db);
    });

  const hoodCount = patients.filter(p => getTechnique(p) === 'HOOD').length;
  const standartCount = patients.filter(p => getTechnique(p) === 'STANDART').length;
  const missingCount = patients.filter(p => hasMissingPrimaryData(p)).length;

  return (
    <div className="space-y-5 text-slate-900">
      {/* Filters & Actions Bar */}
      <div className="bg-white p-5 rounded-2xl shadow-xl border border-slate-200 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Teknik filtreleri */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => setGroupFilter('ALL')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all ${
                groupFilter === 'ALL'
                  ? 'bg-slate-900 text-white shadow-md'
                  : 'bg-slate-100 text-slate-800 hover:bg-slate-200 border border-slate-300'
              }`}
            >
              Tümü ({patients.length})
            </button>
            <button
              onClick={() => setGroupFilter('HOOD')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all ${
                groupFilter === 'HOOD'
                  ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30'
                  : 'bg-blue-50 text-blue-900 hover:bg-blue-100 border border-blue-200'
              }`}
            >
              HOOD ({hoodCount})
            </button>
            <button
              onClick={() => setGroupFilter('STANDART')}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all ${
                groupFilter === 'STANDART'
                  ? 'bg-emerald-600 text-white shadow-md shadow-emerald-500/30'
                  : 'bg-emerald-50 text-emerald-900 hover:bg-emerald-100 border border-emerald-200'
              }`}
            >
              STANDART ({standartCount})
            </button>
          </div>

          {/* Arama + Yeni Kayıt */}
          <div className="flex items-center gap-3">
            <div className="relative flex-1 md:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" size={16} />
              <input
                type="text"
                placeholder="Hasta, Study ID, protokol..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border-2 border-slate-300 bg-white text-slate-900 font-bold focus:border-blue-600 focus:outline-none"
              />
            </div>
            <button
              onClick={onAddNew}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black rounded-xl shadow-md shadow-blue-600/30 flex items-center gap-1.5 transition-all shrink-0"
            >
              <UserPlus size={15} /> Yeni Kayıt
            </button>
          </div>
        </div>

        {/* Ek filtre satırı: Veri Dönemi, Dahil/Dışlanmış, Eksik Veri */}
        <div className="flex flex-wrap items-center gap-3 pt-3 border-t border-slate-100">
          <select
            value={periodFilter}
            onChange={e => setPeriodFilter(e.target.value as any)}
            className="px-3 py-2 rounded-xl border-2 border-slate-300 bg-white text-xs font-black text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">Dönem: Tümü</option>
            <option value="Retrospektif">Retrospektif</option>
            <option value="Prospektif">Prospektif</option>
          </select>

          <select
            value={includedFilter}
            onChange={e => setIncludedFilter(e.target.value as any)}
            className="px-3 py-2 rounded-xl border-2 border-slate-300 bg-white text-xs font-black text-slate-800 focus:border-blue-600 focus:outline-none"
          >
            <option value="ALL">Durum: Tümü</option>
            <option value="INCLUDED">Dahil Edilenler</option>
            <option value="EXCLUDED">Dışlananlar</option>
          </select>

          <button
            type="button"
            onClick={() => setMissingOnly(v => !v)}
            className={`px-3.5 py-2 rounded-xl text-xs font-black inline-flex items-center gap-1.5 transition-all border ${
              missingOnly
                ? 'bg-amber-500 text-white border-amber-600 shadow-md'
                : 'bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100'
            }`}
          >
            <AlertTriangle size={14} /> Eksik Verisi Olanlar ({missingCount})
          </button>

          <span className="ml-auto text-xs font-bold text-slate-500">
            Gösterilen: <strong className="text-slate-900">{filteredPatients.length}</strong> kayıt
          </span>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white uppercase text-[11px] tracking-wider font-black">
                <th className="px-4 py-4">Study ID / Teknik</th>
                <th className="px-4 py-4">Hasta Adı Soyadı</th>
                <th className="px-4 py-4">Yaş</th>
                <th className="px-4 py-4">Dönem / Durum</th>
                <th
                  className="px-4 py-4 cursor-pointer select-none hover:bg-slate-800 transition-colors"
                  onClick={() => setOpDateSort(prev => (prev === 'desc' ? 'asc' : 'desc'))}
                  title="Ameliyat tarihine göre sırala"
                >
                  Ameliyat Tarihi {opDateSort === 'desc' ? '↓' : '↑'}
                </th>
                <th className="px-4 py-4">3. Ay Ped</th>
                <th className="px-4 py-4">Telefon</th>
                <th className="px-4 py-4">Veri Durumu</th>
                <th className="px-4 py-4 text-right">İşlemler</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-bold text-slate-900">
              {filteredPatients.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-6 py-12 text-center text-slate-500 font-bold">
                    Filtrelere uygun hasta bulunamadı.
                  </td>
                </tr>
              ) : (
                filteredPatients.map(p => {
                  const waLink = getWhatsAppLink(p.phone, p.patient_name, p.surgeon);
                  const tech = getTechnique(p);
                  const missingReasons = getMissingDataReasons(p);
                  const opDate = getPatientOpDate(p);

                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-blue-50/60 transition-colors border-b border-slate-100 ${
                        p.included === false ? 'bg-slate-50/80 opacity-80' : ''
                      }`}
                    >
                      <td className="px-4 py-3.5">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="font-mono text-[11px] text-slate-600">{p.study_id || '-'}</span>
                          <span
                            className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-[10px] font-black ${
                              tech === 'HOOD'
                                ? 'bg-blue-100 text-blue-900 border border-blue-300'
                                : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                            }`}
                          >
                            {tech}
                          </span>
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <span className="font-black text-slate-900 block">{p.patient_name}</span>
                        <span className="text-[10px] text-slate-500 font-mono">
                          Protokol: {p.protocol || '-'} · Cerrah: {p.surgeon || 'FK'}
                        </span>
                      </td>

                      <td className="px-4 py-3.5 text-slate-800 whitespace-nowrap">
                        {p.age ? `${p.age} yaş` : '-'}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="flex flex-col gap-1 items-start">
                          <span className="text-[11px] text-slate-700">{p.data_period || '-'}</span>
                          {p.included === false ? (
                            <span className="px-2 py-0.5 rounded text-[10px] font-black bg-rose-100 text-rose-800 border border-rose-300">
                              Dışlandı{p.exclusion_reason ? `: ${p.exclusion_reason}` : ''}
                            </span>
                          ) : (
                            <span className="px-2 py-0.5 rounded text-[10px] font-black bg-emerald-50 text-emerald-800 border border-emerald-200">
                              Dahil
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-slate-800 font-mono">{opDate || '-'}</td>

                      <td className="px-4 py-3.5">
                        {p.pad_3m !== null && p.pad_3m !== undefined ? (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 font-black">
                            {p.pad_3m} ped
                            {p.pad_3m === 0 && ' (Tam)'}
                          </span>
                        ) : (
                          <span className="text-slate-400 font-semibold">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {p.phone && waLink ? (
                          <div className="flex items-center gap-2">
                            <span className="font-mono text-slate-700">{p.phone}</span>
                            <a
                              href={waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg shadow-sm"
                              title="WhatsApp ile aç"
                            >
                              <MessageSquare size={13} />
                            </a>
                          </div>
                        ) : (
                          <span className="text-slate-400 font-normal">{p.phone || '-'}</span>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        {missingReasons.length > 0 ? (
                          <span
                            title={`Eksik: ${missingReasons.join(', ')}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-100 text-amber-900 border border-amber-300 text-[11px] font-black"
                          >
                            <AlertTriangle size={12} /> Eksik veri
                            <span className="font-semibold text-[10px]">({missingReasons.join(', ')})</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2.5 py-1 rounded-lg bg-emerald-100 text-emerald-900 border border-emerald-300 text-[11px] font-black">
                            Tamam
                          </span>
                        )}
                      </td>

                      <td className="px-4 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => setReportPatient(p)}
                            className="p-2 text-blue-700 hover:text-white hover:bg-blue-600 rounded-lg transition-colors bg-blue-50 border border-blue-200"
                            title="PDF Raporu"
                          >
                            <FileText size={15} />
                          </button>
                          <button
                            onClick={() => setSelectedPatient(p)}
                            className="p-2 text-slate-700 hover:text-blue-700 hover:bg-blue-100 rounded-lg transition-colors bg-slate-100 border border-slate-300"
                            title="Detay"
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            onClick={() => onEdit(p)}
                            className="p-2 text-slate-700 hover:text-amber-700 hover:bg-amber-100 rounded-lg transition-colors bg-slate-100 border border-slate-300"
                            title="Düzenle"
                          >
                            <Edit size={15} />
                          </button>
                          <button
                            onClick={() => {
                              if (p.id && confirm(`"${p.patient_name}" kaydını silmek istediğinize emin misiniz?`)) {
                                onDelete(p.id);
                              }
                            }}
                            className="p-2 text-slate-700 hover:text-rose-700 hover:bg-rose-100 rounded-lg transition-colors bg-slate-100 border border-slate-300"
                            title="Sil"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Patient Detail Modal */}
      {selectedPatient && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-3xl w-full p-6 shadow-2xl space-y-4 border-2 border-slate-300 text-slate-900 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b-2 border-slate-200 pb-4">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span
                    className={`inline-block px-3 py-1 rounded text-[11px] font-black ${
                      getTechnique(selectedPatient) === 'HOOD'
                        ? 'bg-blue-100 text-blue-900 border border-blue-300'
                        : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                    }`}
                  >
                    {getTechnique(selectedPatient)}
                  </span>
                  <span className="px-2 py-0.5 bg-slate-100 rounded text-[11px] font-mono font-bold border border-slate-300">
                    {selectedPatient.study_id || 'Study ID yok'}
                  </span>
                  <span className="text-[11px] font-bold text-slate-600">{selectedPatient.data_period || '-'}</span>
                </div>
                <h3 className="text-xl font-black text-slate-900">{selectedPatient.patient_name}</h3>
                <p className="text-xs font-bold text-slate-700">
                  Protokol: {selectedPatient.protocol || '-'} | Cerrah: {selectedPatient.surgeon || 'FK'}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const p = selectedPatient;
                    setSelectedPatient(null);
                    setReportPatient(p);
                  }}
                  className="px-3 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-black inline-flex items-center gap-1.5 shadow-md"
                >
                  <FileText size={15} /> PDF
                </button>
                <button
                  onClick={() => setSelectedPatient(null)}
                  className="p-2 bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-xl border border-slate-300"
                >
                  <X size={20} />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs font-bold">
              <div className="p-4 bg-slate-50 rounded-xl space-y-1.5 border border-slate-200">
                <span className="font-black text-blue-900 block uppercase text-[11px]">Preoperatif</span>
                <p><span className="text-slate-500">Op. Tarihi:</span> {getPatientOpDate(selectedPatient) || '-'}</p>
                <p><span className="text-slate-500">Yaş / VKİ:</span> {selectedPatient.age ?? '-'} / {selectedPatient.bmi ?? '-'}</p>
                <p><span className="text-slate-500">PSA / Hacim:</span> {selectedPatient.psa_preop ?? '-'} ng/mL / {selectedPatient.prostate_volume ?? '-'} cc</p>
                <p><span className="text-slate-500">PI-RADS / Biyopsi ISUP:</span> {selectedPatient.pirads ?? '-'} / {selectedPatient.biopsy_isup ?? '-'}</p>
                <p><span className="text-slate-500">D&apos;Amico / cT:</span> {normalizeDamico(selectedPatient.damico) || '-'} / {selectedPatient.clinical_t_stage || '-'}</p>
                <p><span className="text-slate-500">Preop IPSS / IIEF-5:</span> {selectedPatient.ipss_preop ?? '-'} / {selectedPatient.iief_preop ?? '-'}</p>
              </div>

              <div className="p-4 bg-slate-50 rounded-xl space-y-1.5 border border-slate-200">
                <span className="font-black text-blue-900 block uppercase text-[11px]">İntraop & Postop</span>
                <p><span className="text-slate-500">Konsol / Kan Kaybı:</span> {selectedPatient.console_time ?? '-'} dk / {selectedPatient.blood_loss ?? '-'} mL</p>
                <p><span className="text-slate-500">Kateter Süresi:</span> {selectedPatient.catheter_duration_days ?? '-'} gün</p>
                <p><span className="text-slate-500">Yatış / Dren:</span> {selectedPatient.hospital_stay_days ?? '-'} / {selectedPatient.drain_duration_days ?? '-'} gün</p>
              </div>
            </div>

            {/* 1. Ay Patoloji */}
            <div className="p-4 bg-purple-50 border border-purple-200 rounded-xl text-xs font-bold">
              <span className="font-black text-purple-800 block uppercase text-[10px] mb-2">1. Ay — Patoloji Değerlendirmesi</span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                <div><p className="text-slate-500">pT</p><p className="font-black">{selectedPatient.pt_stage || '-'}</p></div>
                <div><p className="text-slate-500">ISUP</p><p className="font-black">{selectedPatient.pathology_isup ?? '-'}</p></div>
                <div><p className="text-slate-500">Cerrahi Sınır</p><p className="font-black">{normalizeSurgicalMargin(selectedPatient.surgical_margin) || '-'}</p></div>
                <div><p className="text-slate-500">pN</p><p className="font-black">{selectedPatient.pn_stage || '-'}</p></div>
              </div>
              {selectedPatient.pathology && (
                <p className="text-[11px] text-slate-600 mt-2">Eski patoloji metni (salt okunur): {selectedPatient.pathology}</p>
              )}
            </div>

            {/* Takip özeti */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-center text-xs font-bold">
              {(['3m', '6m', '12m'] as const).map(per => {
                const pad = selectedPatient[`pad_${per}`];
                const iciq = selectedPatient[`iciq_${per}`];
                const ipss = selectedPatient[`ipss_${per}`];
                const iief = selectedPatient[`iief_${per}`];
                const legacy = getLegacyIncontinence(selectedPatient, per);
                const c0 = calcCompleteContinence(pad);
                const cs = calcSocialContinence(pad);
                return (
                  <div key={per} className="p-3 bg-blue-50 border border-blue-200 rounded-xl">
                    <span className="font-black text-blue-900 block border-b border-blue-200 pb-1 mb-1">
                      {per.replace('m', '. Ay')}
                    </span>
                    <p>Ped: {pad ?? '-'} {c0 !== null ? (c0 ? '(Tam)' : cs ? '(Sosyal)' : '') : ''}</p>
                    <p>ICIQ: {iciq ?? '-'}</p>
                    <p>IPSS: {ipss ?? '-'} · IIEF: {iief ?? '-'}</p>
                    {legacy && <p className="text-[10px] text-amber-800 mt-1">eski: {legacy}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Printable PDF Report Modal */}
      {reportPatient && (
        <PatientReport patient={reportPatient} onClose={() => setReportPatient(null)} />
      )}
    </div>
  );
}
