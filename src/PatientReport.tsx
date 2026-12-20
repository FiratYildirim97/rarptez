import React from 'react';
import { Patient } from './types';
import {
  calcCompleteContinence,
  calcSocialContinence,
  getPatientOpDate,
  getTechnique,
  normalizeDamico,
  normalizeSurgicalMargin
} from './protocolUtils';
import { Printer, X } from 'lucide-react';

interface PatientReportProps {
  patient: Patient;
  onClose: () => void;
}

export default function PatientReport({ patient, onClose }: PatientReportProps) {
  const handlePrint = () => {
    window.print();
  };

  const getSurgeonTitle = (surgeon?: string | null) => {
    const s = (surgeon || '').toUpperCase().trim();
    if (s === 'FK' || s.includes('FUAT') || s.includes('KIZILAY')) {
      return 'Doç. Dr. Fuat Kızılay';
    }
    if (s === 'MSK' || s.includes('MUSTAFA') || s.includes('KALEMCİ') || s.includes('KALEMCI')) {
      return 'Doç. Dr. Mustafa Serdar Kalemci';
    }
    return s || 'Doç. Dr. Fuat Kızılay';
  };

  const tech = getTechnique(patient);
  const opDate = getPatientOpDate(patient);

  return (
    <div className="fixed inset-0 bg-slate-900/80 backdrop-blur-md flex items-center justify-center p-4 z-50 overflow-y-auto">
      <div className="fixed top-4 right-4 z-50 flex items-center gap-3 print:hidden">
        <button
          onClick={handlePrint}
          className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-black text-xs rounded-xl shadow-xl flex items-center gap-2 transition-all"
        >
          <Printer size={18} /> PDF İndir / Yazdır
        </button>
        <button
          onClick={onClose}
          className="p-2.5 bg-white text-slate-800 hover:bg-slate-100 font-bold rounded-xl border border-slate-300 shadow-md"
        >
          <X size={20} />
        </button>
      </div>

      <div className="bg-white text-slate-900 w-full max-w-4xl p-8 rounded-2xl shadow-2xl my-8 border border-slate-200 print:m-0 print:p-6 print:shadow-none print:w-full print:max-w-none print:border-none">
        <div className="border-b-2 border-slate-900 pb-4 mb-6 flex items-start justify-between">
          <div>
            <h1 className="text-xl font-black text-slate-900 uppercase tracking-tight">
              EGE ÜNİVERSİTESİ TIP FAKÜLTESİ ÜROLOJİ ANABİLİMDALI
            </h1>
            <h2 className="text-sm font-bold text-blue-900 tracking-wide mt-0.5">
              ROBOTİK RADİKAL PROSTATEKTOMİ (RARP) HASTA ÖZETİ VE KLİNİK TAKİP FORMU
            </h2>
            <p className="text-xs font-semibold text-slate-600 mt-1">
              Tez Sorumlusu: <span className="font-extrabold text-slate-800">{getSurgeonTitle(patient.surgeon)}</span> | Araştırmacı:{' '}
              <span className="font-extrabold text-slate-800">Dr. Fırat Yıldırım</span>
            </p>
          </div>
          <div className="text-right">
            <span
              className={`inline-block px-3 py-1 rounded-md text-xs font-black uppercase mb-1 border ${
                tech === 'HOOD'
                  ? 'bg-blue-100 text-blue-900 border-blue-300'
                  : 'bg-emerald-100 text-emerald-900 border-emerald-300'
              }`}
            >
              {tech} TEKNİĞİ
            </span>
            <p className="text-[10px] text-slate-500 font-mono font-bold">
              {patient.study_id ? `${patient.study_id} | ` : ''}
              Rapor: {new Date().toLocaleDateString('tr-TR')}
            </p>
          </div>
        </div>

        <div className="bg-slate-100 p-4 rounded-xl border border-slate-300 grid grid-cols-4 gap-4 text-xs font-bold mb-6">
          <div>
            <span className="text-slate-500 block uppercase text-[10px]">Hasta Adı Soyadı</span>
            <span className="text-slate-900 text-sm font-black">{patient.patient_name}</span>
          </div>
          <div>
            <span className="text-slate-500 block uppercase text-[10px]">Protokol No</span>
            <span className="text-slate-900 text-sm font-mono font-black">{patient.protocol || '-'}</span>
          </div>
          <div>
            <span className="text-slate-500 block uppercase text-[10px]">Dönem</span>
            <span className="text-slate-900 font-bold">{patient.data_period || '-'}</span>
          </div>
          <div>
            <span className="text-slate-500 block uppercase text-[10px]">Operasyon Tarihi</span>
            <span className="text-slate-900 font-bold font-mono">{opDate || '-'}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-6 text-xs font-semibold mb-6">
          <div className="border border-slate-300 rounded-xl p-4 space-y-2 bg-white">
            <h3 className="font-black text-blue-900 uppercase text-[11px] border-b border-slate-200 pb-1.5 mb-2">
              1. Preoperatif Değerlendirme
            </h3>
            <div className="grid grid-cols-2 gap-y-1.5">
              <div><span className="text-slate-500">Yaş / BMI:</span> {patient.age ?? '-'} / {patient.bmi ?? '-'}</div>
              <div><span className="text-slate-500">ASA:</span> {patient.asa_score || '-'}</div>
              <div><span className="text-slate-500">Preop PSA:</span> <strong>{patient.psa_preop ?? '-'} ng/mL</strong></div>
              <div><span className="text-slate-500">Prostat Hacmi:</span> {patient.prostate_volume ?? '-'} cc</div>
              <div><span className="text-slate-500">PI-RADS:</span> {patient.pirads ?? '-'}</div>
              <div><span className="text-slate-500">Biyopsi ISUP:</span> {patient.biopsy_isup ?? '-'}</div>
              <div><span className="text-slate-500">D&apos;Amico / cT:</span> {normalizeDamico(patient.damico) || '-'} / {patient.clinical_t_stage || '-'}</div>
              <div><span className="text-slate-500">Preop IPSS / IIEF-5:</span> {patient.ipss_preop ?? '-'} / {patient.iief_preop ?? '-'}</div>
            </div>
          </div>

          <div className="border border-slate-300 rounded-xl p-4 space-y-2 bg-white">
            <h3 className="font-black text-blue-900 uppercase text-[11px] border-b border-slate-200 pb-1.5 mb-2">
              2. İntraop, Postop & Patoloji (1. Ay)
            </h3>
            <div className="grid grid-cols-2 gap-y-1.5">
              <div><span className="text-slate-500">Konsol / Kan Kaybı:</span> {patient.console_time ?? '-'} dk / {patient.blood_loss ?? '-'} mL</div>
              <div><span className="text-slate-500">Sinir Koruma:</span> {patient.nerve_sparing || '-'}</div>
              <div><span className="text-slate-500">Yatış / Kateter:</span> {patient.hospital_stay_days ?? '-'} / {patient.catheter_duration_days ?? '-'} g</div>
              <div><span className="text-slate-500">Clavien-Dindo:</span> {patient.clavien_dindo || '-'}</div>
              <div><span className="text-slate-500">pT Evresi:</span> <strong>{patient.pt_stage || '-'}</strong></div>
              <div><span className="text-slate-500">Patolojik ISUP:</span> <strong>{patient.pathology_isup ?? '-'}</strong></div>
              <div><span className="text-slate-500">Cerrahi Sınır:</span> <strong>{normalizeSurgicalMargin(patient.surgical_margin) || '-'}</strong></div>
              <div><span className="text-slate-500">pN / LN:</span> {patient.pn_stage || '-'} / {patient.lymph_nodes_removed ?? '-'}</div>
            </div>
          </div>
        </div>

        <div className="border border-slate-300 rounded-xl p-4 mb-8 bg-white">
          <h3 className="font-black text-blue-900 uppercase text-[11px] border-b border-slate-200 pb-2 mb-3">
            3. Fonksiyonel Takip (Kateter / 3 / 6 / 12. Ay)
          </h3>
          <table className="w-full text-center text-xs border-collapse">
            <thead>
              <tr className="bg-slate-100 text-slate-800 uppercase text-[10px] font-black border-b border-slate-300">
                <th className="py-2 text-left px-2">Dönem</th>
                <th className="py-2">Tarih</th>
                <th className="py-2">Ped</th>
                <th className="py-2">Tam / Sosyal</th>
                <th className="py-2">ICIQ-SF</th>
                <th className="py-2">IPSS</th>
                <th className="py-2">IIEF-5</th>
                <th className="py-2">PSA</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 font-bold">
              <tr>
                <td className="py-2 text-left px-2 font-black">Preop (Bazal)</td>
                <td className="py-2">-</td>
                <td className="py-2">-</td>
                <td className="py-2">{patient.preop_continence === true ? 'Kontinan' : patient.preop_continence === false ? 'İnkontinan' : '-'}</td>
                <td className="py-2">-</td>
                <td className="py-2">{patient.ipss_preop ?? '-'}</td>
                <td className="py-2">{patient.iief_preop ?? '-'}</td>
                <td className="py-2">{patient.psa_preop ?? '-'}</td>
              </tr>
              <tr>
                <td className="py-2 text-left px-2 font-black">Kateter Çekimi</td>
                <td className="py-2 font-mono">{patient.visit_date_cath || '-'}</td>
                <td className="py-2">{patient.pad_cath ?? '-'}</td>
                <td className="py-2">
                  {calcCompleteContinence(patient.pad_cath) === null
                    ? '-'
                    : `${calcCompleteContinence(patient.pad_cath) ? 'Evet' : 'Hayır'} / ${calcSocialContinence(patient.pad_cath) ? 'Evet' : 'Hayır'}`}
                </td>
                <td className="py-2">-</td>
                <td className="py-2">-</td>
                <td className="py-2">-</td>
                <td className="py-2">-</td>
              </tr>
              {(['3m', '6m', '12m'] as const).map(per => {
                const pad = patient[`pad_${per}`];
                const c0 = calcCompleteContinence(pad);
                const cs = calcSocialContinence(pad);
                return (
                  <tr key={per}>
                    <td className="py-2 text-left px-2 font-black">{per.replace('m', '. Ay')}</td>
                    <td className="py-2 font-mono">{patient[`visit_date_${per}`] || '-'}</td>
                    <td className="py-2">{pad ?? '-'}</td>
                    <td className="py-2">{c0 === null ? '-' : `${c0 ? 'Evet' : 'Hayır'} / ${cs ? 'Evet' : 'Hayır'}`}</td>
                    <td className="py-2">{patient[`iciq_${per}`] ?? '-'}</td>
                    <td className="py-2">{patient[`ipss_${per}`] ?? '-'}</td>
                    <td className="py-2">{patient[`iief_${per}`] ?? '-'}</td>
                    <td className="py-2">{patient[`psa_${per}`] ?? '-'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="pt-8 border-t-2 border-slate-900 grid grid-cols-2 gap-8 text-center text-xs font-bold">
          <div>
            <p className="text-slate-500 uppercase text-[10px] mb-8">Tez Araştırmacısı / Asistan Hekim</p>
            <p className="font-black text-slate-900 text-sm">Dr. Fırat Yıldırım</p>
            <p className="text-[10px] text-slate-500 font-medium">Ege Üniversitesi Tıp Fakültesi Üroloji AD</p>
          </div>
          <div>
            <p className="text-slate-500 uppercase text-[10px] mb-8">Sorumlu Öğretim Üyesi / Tez Danışmanı</p>
            <p className="font-black text-slate-900 text-sm">{getSurgeonTitle(patient.surgeon)}</p>
            <p className="text-[10px] text-slate-500 font-medium">Ege Üniversitesi Tıp Fakültesi Üroloji AD</p>
          </div>
        </div>
      </div>
    </div>
  );
}
