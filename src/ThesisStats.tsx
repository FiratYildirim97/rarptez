import React from 'react';
import { Patient } from './types';
import { computeDescriptiveCategorical, computeDescriptiveNumeric } from './statsUtils';
import { exportToCSV, exportToExcel } from './ExportUtils';
import { getTechnique } from './protocolUtils';
import { Download, FileSpreadsheet, AlertTriangle, ShieldCheck } from 'lucide-react';

interface ThesisStatsProps {
  patients: Patient[];
}

export default function ThesisStats({ patients }: ThesisStatsProps) {
  const included = patients.filter(p => p.included !== false);
  const hoodIncluded = included.filter(p => getTechnique(p) === 'HOOD');
  const stdIncluded = included.filter(p => getTechnique(p) === 'STANDART');

  const numRows = computeDescriptiveNumeric(patients);
  const catRows = computeDescriptiveCategorical(patients);

  const fmtNum = (n: number, mean: number | null, sd: number | null, median: number | null) => {
    if (n === 0 || mean === null) return <span className="text-slate-400 font-semibold">—</span>;
    return (
      <div>
        <span className="font-black">
          {mean} ± {sd ?? '—'}
        </span>
        <span className="block text-[10px] text-slate-500 font-semibold">
          Medyan: {median ?? '—'} · n={n}
        </span>
      </div>
    );
  };

  const fmtCat = (count: number, denom: number, pct: number | null) => {
    if (denom === 0 || pct === null) return <span className="text-slate-400 font-semibold">—</span>;
    return (
      <span>
        <strong>{count}</strong> / {denom} <span className="text-slate-500">(%{pct})</span>
      </span>
    );
  };

  const handleIdentifiedExport = (format: 'xlsx' | 'csv') => {
    const ok = confirm(
      'DİKKAT: Bu dışa aktarım hasta adı, protokol numarası ve telefon numarası gibi KİMLİK BİLGİLERİNİ içerir.\n\nYalnızca güvenli ve yetkili ortamda saklayınız. Devam etmek istiyor musunuz?'
    );
    if (!ok) return;
    if (format === 'xlsx') exportToExcel(patients, true);
    else exportToCSV(patients, true);
  };

  return (
    <div className="space-y-6 text-slate-900">
      {/* Banner */}
      <div className="bg-gradient-to-r from-blue-700 to-indigo-800 text-white p-6 rounded-2xl shadow-xl flex flex-col gap-4">
        <div>
          <span className="bg-white/20 text-white text-[10px] font-black uppercase px-3 py-1 rounded-md tracking-wider">
            Tanımlayıcı Özet & SPSS Dışa Aktarım
          </span>
          <h2 className="text-xl font-black mt-2">HOOD vs. STANDART — Tanımlayıcı İstatistikler</h2>
          <p className="text-xs text-blue-100 mt-1">
            Dahil edilen hastalar üzerinden hesaplanır: HOOD (n={hoodIncluded.length}), STANDART (n={stdIncluded.length}).
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => exportToExcel(patients, false)}
            className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-white font-black text-xs rounded-xl shadow-md flex items-center gap-2 transition-all"
          >
            <Download size={16} /> SPSS Excel (.xlsx) — Kimliksiz + Kod Kitabı
          </button>
          <button
            onClick={() => exportToCSV(patients, false)}
            className="px-4 py-2.5 bg-cyan-500 hover:bg-cyan-600 text-white font-black text-xs rounded-xl shadow-md flex items-center gap-2 transition-all"
          >
            <Download size={16} /> SPSS CSV (UTF-8) — Kimliksiz
          </button>
          <button
            onClick={() => handleIdentifiedExport('xlsx')}
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white font-black text-xs rounded-xl shadow-md flex items-center gap-2 transition-all"
          >
            <ShieldCheck size={16} /> Kimlikli Excel (.xlsx)
          </button>
        </div>
      </div>

      {/* Warning Notice */}
      <div className="p-4 bg-amber-50 border-2 border-amber-300 rounded-2xl text-xs font-bold text-amber-950 flex items-start gap-2.5">
        <AlertTriangle size={18} className="text-amber-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-black uppercase tracking-wide">Yalnızca tanımlayıcı, tez analizi için kullanmayın</p>
          <p className="font-semibold text-amber-900 mt-0.5">
            Bu ekranda p değeri hesaplanmaz. Nihai hipotez testleri ve çok değişkenli analizler için kimliksiz SPSS (.xlsx/.csv) verisetini indirip SPSS/R/Jamovi üzerinde analiz yapınız.
          </p>
        </div>
      </div>

      {/* Kategorik Özet */}
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="text-blue-600" size={18} />
            Kategorik Değişkenler — Sayı (%)
          </h3>
          <span className="text-[11px] font-bold text-slate-500">Dahil edilen kayıtlar</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white uppercase text-[11px] tracking-wider font-black">
                <th className="px-4 py-3.5">Değişken</th>
                <th className="px-4 py-3.5">HOOD (n={hoodIncluded.length})</th>
                <th className="px-4 py-3.5">STANDART (n={stdIncluded.length})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-bold text-slate-900">
              {catRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-blue-50/40">
                  <td className="px-4 py-3 font-black">{row.variableName}</td>
                  <td className="px-4 py-3 text-blue-900">{fmtCat(row.hoodCount, row.hoodDenom, row.hoodPct)}</td>
                  <td className="px-4 py-3 text-emerald-900">{fmtCat(row.standartCount, row.standartDenom, row.standartPct)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Sayısal Özet */}
      <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <h3 className="text-sm font-black text-slate-900 flex items-center gap-2">
            <FileSpreadsheet className="text-indigo-600" size={18} />
            Sayısal Değişkenler — n, Ortalama ± SS, Medyan
          </h3>
          <span className="text-[11px] font-bold text-slate-500">0 değerleri geçerli sayılır</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="bg-slate-900 text-white uppercase text-[11px] tracking-wider font-black">
                <th className="px-4 py-3.5">Değişken</th>
                <th className="px-4 py-3.5">HOOD (n={hoodIncluded.length})</th>
                <th className="px-4 py-3.5">STANDART (n={stdIncluded.length})</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 font-bold text-slate-900">
              {numRows.map((row, idx) => (
                <tr key={idx} className="hover:bg-blue-50/40">
                  <td className="px-4 py-3 font-black">
                    {row.variableName}{' '}
                    <span className="text-[10px] text-slate-500 font-medium">({row.unit})</span>
                  </td>
                  <td className="px-4 py-3 text-blue-900">
                    {fmtNum(row.hoodN, row.hoodMean, row.hoodSD, row.hoodMedian)}
                  </td>
                  <td className="px-4 py-3 text-emerald-900">
                    {fmtNum(row.standartN, row.standartMean, row.standartSD, row.standartMedian)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
