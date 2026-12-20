import React, { useState, useEffect } from 'react';
import { UpcomingOperation, Patient } from './types';
import { supabase } from './supabaseClient';
import { fetchFromSecondarySupabase } from './secondarySupabaseClient';
import { Calendar, Plus, CheckCircle2, Trash2, Clock, Zap } from 'lucide-react';

interface UpcomingOperationsProps {
  onConvertToThesis: (patientData: Partial<Patient>, upcomingId?: string) => void;
}

export default function UpcomingOperations({ onConvertToThesis }: UpcomingOperationsProps) {
  const [upcomingOps, setUpcomingOps] = useState<UpcomingOperation[]>([]);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);

  const [showAddModal, setShowAddModal] = useState(false);
  const [newOp, setNewOp] = useState<Partial<UpcomingOperation>>({
    patient_name: '',
    protocol: '',
    phone: '',
    age: null,
    op_date: new Date().toISOString().split('T')[0],
    surgeon: 'FK',
    notes: ''
  });

  const SYNC_START_DATE = '2026-01-01';

  const normalizeName = (val?: string | null) =>
    String(val || '')
      .replace(/İ/g, 'i')
      .replace(/I/g, 'ı')
      .replace(/Ğ/g, 'ğ')
      .replace(/Ü/g, 'ü')
      .replace(/Ş/g, 'ş')
      .replace(/Ö/g, 'ö')
      .replace(/Ç/g, 'ç')
      .toLowerCase()
      .replace(/\s+/g, ' ')
      .trim();

  const normalizeProtocol = (val?: string | null) =>
    String(val || '')
      .replace(/\s+/g, '')
      .toLowerCase()
      .trim();

  const loadSupabaseUpcomingCases = async () => {
    setIsSyncing(true);
    try {
      const { data, error } = await supabase
        .from('upcoming_operations')
        .select('*')
        .order('op_date', { ascending: true });

      if (error) {
        console.error("Supabase fetch error:", error);
      } else if (data) {
        const formatted: UpcomingOperation[] = data.map(item => ({
          id: item.id,
          patient_name: item.patient_name,
          protocol: item.protocol,
          phone: item.phone,
          age: item.age ?? null,
          op_date: item.op_date,
          surgeon: item.surgeon || 'FK',
          notes: item.notes,
          source: item.source || 'SUPABASE',
          status: item.status || 'SCHEDULED'
        }));
        setUpcomingOps(formatted);
      }
    } catch (err) {
      console.error("Supabase load error:", err);
    } finally {
      setIsSyncing(false);
    }
  };

  useEffect(() => {
    loadSupabaseUpcomingCases();

    const channel = supabase
      .channel('upcoming_operations_changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'upcoming_operations' }, () => {
        loadSupabaseUpcomingCases();
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // Fetch from Secondary Supabase Project (surgeries table) - with deduplication
  const loadSecondarySupabaseCases = async () => {
    setIsSyncing(true);
    setSyncStatusMsg(null);
    try {
      // 1) Mevcut upcoming_operations (tekrar kontrolü ve boş yaşları doldurma için)
      const { data: existingUpcoming } = await supabase
        .from('upcoming_operations')
        .select('id, protocol, patient_name, op_date, age');

      const upcomingByKey = new Map<string, { id: string; age: number | null }>();
      const upcomingByProt = new Map<string, { id: string; age: number | null }>();
      const upcomingByNameDate = new Map<string, { id: string; age: number | null }>();
      (existingUpcoming || []).forEach((e: any) => {
        const entry = { id: e.id, age: e.age ?? null };
        const prot = normalizeProtocol(e.protocol);
        const name = normalizeName(e.patient_name);
        const opDate = String(e.op_date || '').trim().slice(0, 10);
        upcomingByKey.set(`${prot}_${name}_${opDate}`, entry);
        if (prot) upcomingByProt.set(prot, entry);
        if (name && opDate) upcomingByNameDate.set(`${name}_${opDate}`, entry);
      });

      // 2) Mevcut patients (ana listede olanları tekrar çekme)
      const { data: existingPatients } = await supabase
        .from('patients')
        .select('protocol, patient_name, op_date, op_date_formatted');

      const patientProtocols = new Set<string>();
      const patientNameDates = new Set<string>();
      const patientNamesNoDate = new Set<string>();
      (existingPatients || []).forEach((p: any) => {
        const prot = normalizeProtocol(p.protocol);
        const name = normalizeName(p.patient_name);
        const opDateRaw = p.op_date_formatted || p.op_date || '';
        const opDate = /^\d{4}-\d{2}-\d{2}/.test(String(opDateRaw).trim())
          ? String(opDateRaw).trim().slice(0, 10)
          : '';
        if (prot) patientProtocols.add(prot);
        if (name && opDate) patientNameDates.add(`${name}_${opDate}`);
        else if (name) patientNamesNoDate.add(name);
      });

      // 3) 01.01.2026 ve sonrası robotik (MSK hariç) vakaları çek
      const { cases: secCases, rawError } = await fetchFromSecondarySupabase(SYNC_START_DATE);

      if (secCases && secCases.length > 0) {
        let addedCount = 0;
        let updatedAgeCount = 0;
        let skippedInPatients = 0;
        let skippedInUpcoming = 0;

        for (const secCase of secCases) {
          const prot = normalizeProtocol(secCase.protocol);
          const name = normalizeName(secCase.patient_name);
          const opDate = String(secCase.op_date || '').trim().slice(0, 10);

          // Ana hasta listesinde zaten var mı?
          if (
            (prot && patientProtocols.has(prot)) ||
            (name && opDate && patientNameDates.has(`${name}_${opDate}`)) ||
            (name && patientNamesNoDate.has(name))
          ) {
            skippedInPatients++;
            continue;
          }

          // Gelecek operasyonlar listesinde zaten var mı?
          const prevUpcoming =
            upcomingByKey.get(`${prot}_${name}_${opDate}`) ||
            (prot ? upcomingByProt.get(prot) : undefined) ||
            (name && opDate ? upcomingByNameDate.get(`${name}_${opDate}`) : undefined);

          if (prevUpcoming) {
            if (prevUpcoming.age === null && secCase.age !== null && secCase.age !== undefined) {
              const { error: upErr } = await supabase
                .from('upcoming_operations')
                .update({ age: secCase.age })
                .eq('id', prevUpcoming.id);
              if (!upErr) updatedAgeCount++;
            } else {
              skippedInUpcoming++;
            }
            continue;
          }

          const { error } = await supabase.from('upcoming_operations').insert([{
            patient_name: secCase.patient_name,
            protocol: secCase.protocol,
            phone: secCase.phone,
            age: secCase.age ?? null,
            op_date: secCase.op_date,
            surgeon: secCase.surgeon || 'FK',
            notes: secCase.notes,
            source: 'SECONDARY_SUPABASE',
            status: 'SCHEDULED'
          }]);
          if (!error) {
            addedCount++;
            const newEntry = { id: '', age: secCase.age ?? null };
            upcomingByKey.set(`${prot}_${name}_${opDate}`, newEntry);
            if (prot) upcomingByProt.set(prot, newEntry);
            if (name && opDate) upcomingByNameDate.set(`${name}_${opDate}`, newEntry);
          }
        }

        const parts = [`✅ ${addedCount} yeni vaka eklendi (01.01.2026+)`];
        if (updatedAgeCount > 0) parts.push(`${updatedAgeCount} mevcut kaydın yaşı güncellendi`);
        if (skippedInPatients > 0) parts.push(`${skippedInPatients} hasta listenizde olduğu için atlandı`);
        if (skippedInUpcoming > 0) parts.push(`${skippedInUpcoming} zaten bu listede olduğu için atlandı`);
        setSyncStatusMsg(`${parts.join(', ')}.`);
        loadSupabaseUpcomingCases();
      } else if (rawError) {
        setSyncStatusMsg(`⚠️ Bağlantı hatası: ${rawError}`);
      } else {
        setSyncStatusMsg(`ℹ️ 01.01.2026 ve sonrasına ait yeni robotik vaka bulunamadı.`);
      }
    } catch (err: any) {
      console.error("Sync error:", err);
      setSyncStatusMsg("⚠️ Bağlantı hatası: " + err.message);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleAddManual = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newOp.patient_name || !newOp.op_date) return;

    const { error } = await supabase.from('upcoming_operations').insert([{
      patient_name: newOp.patient_name,
      protocol: newOp.protocol || '',
      phone: newOp.phone || '',
      age: newOp.age ?? null,
      op_date: newOp.op_date,
      surgeon: newOp.surgeon || 'FK',
      notes: newOp.notes || '',
      source: 'SUPABASE',
      status: 'SCHEDULED'
    }]);

    if (error) {
      alert("Hata oluştu: " + error.message);
    } else {
      setShowAddModal(false);
      setNewOp({
        patient_name: '',
        protocol: '',
        phone: '',
        age: null,
        op_date: new Date().toISOString().split('T')[0],
        surgeon: 'FK',
        notes: ''
      });
      loadSupabaseUpcomingCases();
    }
  };

  const handleDelete = async (id: string) => {
    if (confirm("Bu ameliyat kaydını silmek istediğinize emin misiniz?")) {
      const { error } = await supabase.from('upcoming_operations').delete().eq('id', id);
      if (!error) {
        setUpcomingOps(prev => prev.filter(o => o.id !== id));
      }
    }
  };

  const handleCompleteSurgery = async (op: UpcomingOperation) => {
    const patientData: Partial<Patient> = {
      patient_name: op.patient_name,
      protocol: op.protocol,
      phone: op.phone,
      age: op.age ?? null,
      surgeon: op.surgeon,
      op_date: op.op_date,
    };

    onConvertToThesis(patientData, op.id);
  };

  return (
    <div className="space-y-6 text-slate-900">
      {/* Clean Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 to-blue-950 text-white p-6 rounded-2xl shadow-xl flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-black flex items-center gap-2.5">
            <Calendar className="text-blue-400" size={28} /> Gelecek Operasyonlar
          </h2>
        </div>

        {/* EXACTLY 2 BUTTONS WITH TITLE CASE */}
        <div className="flex items-center gap-3">
          <button
            onClick={loadSecondarySupabaseCases}
            disabled={isSyncing}
            className="px-4 py-2.5 bg-amber-500 hover:bg-amber-600 text-white text-xs font-black rounded-xl shadow-lg shadow-amber-500/30 flex items-center gap-2 transition-all shrink-0 disabled:opacity-50"
            title="Ameliyat listesinden hastaları çek"
          >
            <Zap size={16} className={isSyncing ? "animate-spin text-yellow-200" : "text-yellow-300"} />
            {isSyncing ? "Hastalar Çekiliyor..." : "Listeden Hasta Çek"}
          </button>

          <button
            onClick={() => setShowAddModal(true)}
            className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black rounded-xl shadow-lg shadow-blue-600/30 flex items-center gap-2 transition-all shrink-0"
          >
            <Plus size={16} /> Manuel Hasta Ekle
          </button>
        </div>
      </div>

      {/* Sync Notification Banner - simple, no debug info */}
      {syncStatusMsg && (
        <div className={`p-3 rounded-xl text-xs font-bold flex items-center justify-between shadow-sm border ${
          syncStatusMsg.startsWith('✅') ? 'bg-emerald-50 border-emerald-300 text-emerald-900' :
          syncStatusMsg.startsWith('⚠️') ? 'bg-rose-50 border-rose-300 text-rose-900' :
          'bg-blue-50 border-blue-200 text-blue-900'
        }`}>
          <span>{syncStatusMsg}</span>
          <button onClick={() => setSyncStatusMsg(null)} className="ml-4 opacity-60 hover:opacity-100 font-extrabold">✕</button>
        </div>
      )}

      {/* Operations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {upcomingOps.length === 0 ? (
          <div className="col-span-full bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-3">
            <p className="text-slate-700 font-black text-base">Henüz Gelecek Ameliyat Kaydı Bulunmuyor</p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Yukarıdaki <strong>"Listeden Hasta Çek"</strong> butonuna basarak ameliyat listesinden vakaları aktarabilir veya <strong>"Manuel Hasta Ekle"</strong> butonunu kullanabilirsiniz.
            </p>
          </div>
        ) : (
          upcomingOps.map(op => {
            const opDateObj = new Date(op.op_date);
            const todayObj = new Date();
            const diffDays = Math.ceil((opDateObj.getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));

            return (
              <div key={op.id} className="bg-white rounded-2xl border-2 border-slate-200 p-6 shadow-xl space-y-4 flex flex-col justify-between hover:border-blue-500 transition-all">
                <div>
                  <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-3">
                    <span className="px-2.5 py-1 rounded-md text-[10px] font-black uppercase bg-blue-100 text-blue-900 border border-blue-200">
                      🗓 Planlanan Vaka
                    </span>
                    <span className="text-xs font-mono font-extrabold text-slate-700">
                      Cerrah: {op.surgeon || 'FK'}
                    </span>
                  </div>

                  <h3 className="text-lg font-black text-slate-900">{op.patient_name}</h3>
                  <p className="text-xs font-bold text-slate-600 mt-0.5">
                    Protokol: <span className="font-mono text-slate-900 font-extrabold">{op.protocol || '-'}</span> | Tel: {op.phone || '-'}
                    {op.age ? ` | Yaş: ${op.age}` : ''}
                  </p>

                  <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs font-bold space-y-1">
                    <div className="flex items-center gap-1.5 text-blue-900">
                      <Clock size={14} />
                      <span>Planlanan Ameliyat Tarihi: <strong>{op.op_date}</strong></span>
                    </div>
                    <p className="text-[11px] text-slate-500 font-medium">
                      {diffDays > 0 ? `🗓 Ameliyata ${diffDays} gün var` : diffDays === 0 ? '🔥 BUGÜN AMELİYAT GÜNÜ' : '⏳ Ameliyat Günü Geldi'}
                    </p>
                    {op.notes && (
                      <p className="text-slate-700 border-t border-slate-200 pt-1.5 mt-1 text-[11px]">
                        <strong>Notlar / Ameliyat:</strong> {op.notes}
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <button
                    onClick={() => handleDelete(op.id!)}
                    className="p-2 text-slate-400 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition-colors"
                    title="Sil"
                  >
                    <Trash2 size={16} />
                  </button>

                  <button
                    onClick={() => handleCompleteSurgery(op)}
                    className="flex-1 px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-black flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/30 transition-all"
                  >
                    <CheckCircle2 size={16} /> Ameliyat Tamamlandı -&gt; Teze Aktar
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Manual Add Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-900/70 backdrop-blur-md flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 border-2 border-slate-300">
            <h3 className="text-lg font-black text-slate-900">Manuel Hasta Ekle</h3>
            <form onSubmit={handleAddManual} className="space-y-3 text-xs font-bold">
              <div>
                <label className="block text-slate-700 mb-1">Hasta Adı Soyadı *</label>
                <input
                  type="text"
                  required
                  value={newOp.patient_name}
                  onChange={e => setNewOp({ ...newOp, patient_name: e.target.value })}
                  className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 mb-1">Protokol No</label>
                <input
                  type="text"
                  value={newOp.protocol || ''}
                  onChange={e => setNewOp({ ...newOp, protocol: e.target.value })}
                  className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1">Telefon</label>
                  <input
                    type="text"
                    value={newOp.phone || ''}
                    onChange={e => setNewOp({ ...newOp, phone: e.target.value })}
                    className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1">Yaş</label>
                  <input
                    type="number"
                    min={18}
                    max={120}
                    value={newOp.age ?? ''}
                    onChange={e => setNewOp({ ...newOp, age: e.target.value === '' ? null : Number(e.target.value) })}
                    className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 mb-1">Planlanan Ameliyat Tarihi *</label>
                  <input
                    type="date"
                    required
                    value={newOp.op_date}
                    onChange={e => setNewOp({ ...newOp, op_date: e.target.value })}
                    className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-700 mb-1">Sorumlu Cerrah</label>
                  <select
                    value={newOp.surgeon}
                    onChange={e => setNewOp({ ...newOp, surgeon: e.target.value })}
                    className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl focus:border-blue-600 focus:outline-none"
                  >
                    <option value="FK">FK (Fuat Kızılay)</option>
                    <option value="MSK">MSK (Mustafa Serdar Kalemci)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 mb-1">Preop Notlar (PSA, Biyopsi vb.)</label>
                <textarea
                  rows={2}
                  value={newOp.notes || ''}
                  onChange={e => setNewOp({ ...newOp, notes: e.target.value })}
                  className="w-full px-3 py-2 border-2 border-slate-300 rounded-xl focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-xl font-bold"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-black shadow-md"
                >
                  Kaydet
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
