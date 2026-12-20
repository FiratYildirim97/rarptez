import React from 'react';
import { Patient, STUDY_CUTOFF_DATE, STUDY_TARGET_PER_GROUP } from './types';
import { diffDaysBetween, getTechnique, toNumericScore } from './protocolUtils';
import { Activity, Users, Clock, Droplets, HeartPulse, Award, Target, CalendarClock, CheckCircle2 } from 'lucide-react';
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend
} from 'chart.js';
import { Line, Bar } from 'react-chartjs-2';

ChartJS.register(
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Title,
  Tooltip,
  Legend
);

interface DashboardProps {
  patients: Patient[];
}

export default function Dashboard({ patients }: DashboardProps) {
  const includedPatients = patients.filter(p => p.included !== false);
  const hoodPatients = includedPatients.filter(p => getTechnique(p) === 'HOOD');
  const standartPatients = includedPatients.filter(p => getTechnique(p) === 'STANDART');

  const completed3mTotal = includedPatients.filter(p => p.pad_3m !== null && p.pad_3m !== undefined).length;
  const completed3mHood = hoodPatients.filter(p => p.pad_3m !== null && p.pad_3m !== undefined).length;
  const completed3mStd = standartPatients.filter(p => p.pad_3m !== null && p.pad_3m !== undefined).length;

  const todayIso = new Date().toISOString().split('T')[0];
  const daysRemaining = diffDaysBetween(todayIso, STUDY_CUTOFF_DATE);

  const hoodPct = Math.min(100, Math.round((hoodPatients.length / STUDY_TARGET_PER_GROUP) * 100));
  const stdPct = Math.min(100, Math.round((standartPatients.length / STUDY_TARGET_PER_GROUP) * 100));

  const calcAvg = (arr: Patient[], key: keyof Patient): number => {
    const valid = arr
      .map(p => toNumericScore(p[key] as number | string | null | undefined))
      .filter((n): n is number => n !== null);
    if (valid.length === 0) return 0;
    return Number((valid.reduce((a, b) => a + b, 0) / valid.length).toFixed(1));
  };

  // Trend data (protokol: Preop, 3. Ay, 6. Ay, 12. Ay)
  const ipssTimeline = {
    labels: ['Preop', '3. Ay', '6. Ay', '12. Ay'],
    datasets: [
      {
        label: 'HOOD IPSS',
        data: [
          calcAvg(hoodPatients, 'ipss_preop'),
          calcAvg(hoodPatients, 'ipss_3m'),
          calcAvg(hoodPatients, 'ipss_6m'),
          calcAvg(hoodPatients, 'ipss_12m')
        ],
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37, 99, 235, 0.15)',
        tension: 0.3,
        fill: true
      },
      {
        label: 'STANDART IPSS',
        data: [
          calcAvg(standartPatients, 'ipss_preop'),
          calcAvg(standartPatients, 'ipss_3m'),
          calcAvg(standartPatients, 'ipss_6m'),
          calcAvg(standartPatients, 'ipss_12m')
        ],
        borderColor: '#059669',
        backgroundColor: 'rgba(5, 150, 105, 0.15)',
        tension: 0.3,
        fill: true
      }
    ]
  };

  const iiefTimeline = {
    labels: ['Preop', '3. Ay', '6. Ay', '12. Ay'],
    datasets: [
      {
        label: 'HOOD IIEF-5',
        data: [
          calcAvg(hoodPatients, 'iief_preop'),
          calcAvg(hoodPatients, 'iief_3m'),
          calcAvg(hoodPatients, 'iief_6m'),
          calcAvg(hoodPatients, 'iief_12m')
        ],
        backgroundColor: '#2563eb'
      },
      {
        label: 'STANDART IIEF-5',
        data: [
          calcAvg(standartPatients, 'iief_preop'),
          calcAvg(standartPatients, 'iief_3m'),
          calcAvg(standartPatients, 'iief_6m'),
          calcAvg(standartPatients, 'iief_12m')
        ],
        backgroundColor: '#059669'
      }
    ]
  };

  return (
    <div className="space-y-6 text-slate-900">
      {/* Hasta Alım Göstergesi */}
      <div className="bg-white rounded-2xl p-6 shadow-xl border border-slate-200 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider flex items-center gap-2">
            <Target className="text-blue-600" size={18} /> Hasta Alım İlerleme Göstergesi (Hedef: {STUDY_TARGET_PER_GROUP} / grup)
          </h3>
          <div className="flex items-center gap-2 text-xs font-black">
            <span className="px-3 py-1.5 rounded-xl bg-indigo-50 text-indigo-900 border border-indigo-200 inline-flex items-center gap-1.5">
              <CalendarClock size={14} /> Kesim: 30.09.2027 (
              {daysRemaining !== null ? (daysRemaining >= 0 ? `${daysRemaining} gün kaldı` : `${Math.abs(daysRemaining)} gün geçti`) : '-'})
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {/* HOOD progress */}
          <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-2">
            <div className="flex items-center justify-between text-xs font-black text-blue-900">
              <span>HOOD (Dahil)</span>
              <span className="font-mono">{hoodPatients.length} / {STUDY_TARGET_PER_GROUP} (%{hoodPct})</span>
            </div>
            <div className="w-full h-3 bg-blue-200/70 rounded-full overflow-hidden">
              <div className="h-full bg-blue-600 rounded-full transition-all" style={{ width: `${hoodPct}%` }} />
            </div>
          </div>

          {/* STANDART progress */}
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2">
            <div className="flex items-center justify-between text-xs font-black text-emerald-900">
              <span>STANDART (Dahil)</span>
              <span className="font-mono">{standartPatients.length} / {STUDY_TARGET_PER_GROUP} (%{stdPct})</span>
            </div>
            <div className="w-full h-3 bg-emerald-200/70 rounded-full overflow-hidden">
              <div className="h-full bg-emerald-600 rounded-full transition-all" style={{ width: `${stdPct}%` }} />
            </div>
          </div>

          {/* 3. ay tamamlanan */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-300 flex items-center justify-between">
            <div>
              <p className="text-[11px] font-black uppercase text-slate-600">3. Ay Verisi Tamamlanan</p>
              <p className="text-2xl font-black text-slate-900 mt-0.5">
                {completed3mTotal} <span className="text-xs font-bold text-slate-500">/ {includedPatients.length} dahil</span>
              </p>
              <p className="text-[10px] font-bold text-slate-600 mt-0.5">
                HOOD: {completed3mHood} · STANDART: {completed3mStd}
              </p>
            </div>
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <CheckCircle2 size={22} />
            </div>
          </div>
        </div>
      </div>

      {/* Metric Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <div className="bg-gradient-to-br from-blue-700 to-indigo-800 text-white rounded-2xl p-6 shadow-xl">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-black tracking-wider text-blue-200">Dahil Edilen Hasta</p>
              <h3 className="text-3xl font-black mt-1">{includedPatients.length}</h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-white/20 flex items-center justify-center">
              <Users size={24} />
            </div>
          </div>
          <div className="mt-4 flex items-center gap-2 text-[11px] font-black">
            <span className="bg-white/20 px-2.5 py-1 rounded-lg">Toplam kayıt: {patients.length}</span>
            <span className="bg-white/20 px-2.5 py-1 rounded-lg">Dışlanan: {patients.length - includedPatients.length}</span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-xl border border-slate-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-black tracking-wider text-slate-600">Ort. Preop PSA</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">
                {calcAvg(includedPatients, 'psa_preop')} <span className="text-xs font-bold text-slate-600">ng/mL</span>
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center border border-blue-200">
              <HeartPulse size={24} />
            </div>
          </div>
          <div className="mt-4 text-xs font-bold text-slate-700 flex justify-between border-t border-slate-200 pt-2">
            <span>HOOD: <strong className="text-blue-700">{calcAvg(hoodPatients, 'psa_preop')}</strong></span>
            <span>STD: <strong className="text-emerald-700">{calcAvg(standartPatients, 'psa_preop')}</strong></span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-xl border border-slate-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-black tracking-wider text-slate-600">Ort. Konsol Süresi</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">
                {calcAvg(includedPatients, 'console_time')} <span className="text-xs font-bold text-slate-600">dk</span>
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-indigo-100 text-indigo-700 flex items-center justify-center border border-indigo-200">
              <Clock size={24} />
            </div>
          </div>
          <div className="mt-4 text-xs font-bold text-slate-700 flex justify-between border-t border-slate-200 pt-2">
            <span>HOOD: <strong className="text-blue-700">{calcAvg(hoodPatients, 'console_time')} dk</strong></span>
            <span>STD: <strong className="text-emerald-700">{calcAvg(standartPatients, 'console_time')} dk</strong></span>
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-xl border border-slate-200">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-black tracking-wider text-slate-600">Ort. Kan Kaybı</p>
              <h3 className="text-2xl font-black text-slate-900 mt-1">
                {calcAvg(includedPatients, 'blood_loss')} <span className="text-xs font-bold text-slate-600">mL</span>
              </h3>
            </div>
            <div className="w-12 h-12 rounded-xl bg-rose-100 text-rose-700 flex items-center justify-center border border-rose-200">
              <Droplets size={24} />
            </div>
          </div>
          <div className="mt-4 text-xs font-bold text-slate-700 flex justify-between border-t border-slate-200 pt-2">
            <span>HOOD: <strong className="text-blue-700">{calcAvg(hoodPatients, 'blood_loss')} mL</strong></span>
            <span>STD: <strong className="text-emerald-700">{calcAvg(standartPatients, 'blood_loss')} mL</strong></span>
          </div>
        </div>
      </div>

      {/* Charts Section */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-xl border border-slate-200">
          <h3 className="text-sm font-black text-slate-900 mb-4 flex items-center gap-2">
            <Activity className="text-blue-600" size={18} /> IPSS Değişim Eğrisi (Preop / 3 / 6 / 12. Ay)
          </h3>
          <div className="h-64">
            <Line
              data={ipssTimeline}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom', labels: { font: { weight: 'bold' } } } }
              }}
            />
          </div>
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-xl border border-slate-200">
          <h3 className="text-sm font-black text-slate-900 mb-4 flex items-center gap-2">
            <Award className="text-emerald-600" size={18} /> IIEF-5 İyileşme Özeti (Preop / 3 / 6 / 12. Ay)
          </h3>
          <div className="h-64">
            <Bar
              data={iiefTimeline}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom', labels: { font: { weight: 'bold' } } } }
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
