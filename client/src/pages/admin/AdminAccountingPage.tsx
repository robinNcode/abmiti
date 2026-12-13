import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Plus, Save, Trash2 } from 'lucide-react';
import { accountingApi } from '@/api/accounting.api';

interface LedgerHead {
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
  role?: string;
  isSystem?: boolean;
}

interface CategoryRule {
  keyword: string;
  entryType: 'income' | 'expense' | 'savings' | 'investment' | 'payable' | 'receivable';
  accountCode: string;
}

export default function AdminAccountingPage() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [heads, setHeads] = useState<LedgerHead[]>([]);
  const [sourceMappings, setSourceMappings] = useState<Record<string, string>>({});
  const [categoryMappings, setCategoryMappings] = useState<CategoryRule[]>([]);
  const [salaryRule, setSalaryRule] = useState({
    accountCode: '1100',
    incomeAccountCode: '4010',
    windowStartDay: 1,
    windowEndDay: 15,
    tolerancePct: 15,
    detectionMode: 'LARGEST_CREDIT_IN_WINDOW',
  });

  useEffect(() => {
    accountingApi
      .getAdminConfig()
      .then((cfg) => {
        setHeads(cfg.ledgerHeads ?? []);
        setSourceMappings(cfg.sourceMappings ?? {});
        setCategoryMappings(cfg.categoryMappings ?? []);
        if (cfg.defaultSalaryRule) setSalaryRule(cfg.defaultSalaryRule);
      })
      .catch(() => toast.error('Failed to load accounting config'))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    setSaving(true);
    try {
      await accountingApi.saveAdminConfig({
        ledgerHeads: heads,
        sourceMappings,
        categoryMappings,
        defaultSalaryRule: salaryRule,
      });
      toast.success('Ledger heads & auto-posting rules saved');
    } catch {
      toast.error('Failed to save accounting config');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center py-20">
        <div className="w-6 h-6 border-2 border-terra-light border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  return (
    <div className="p-4 md:p-8 max-w-[1400px] mx-auto w-full space-y-6 text-white">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold">Ledger Heads & Auto-Posting Rules</h1>
          <p className="text-xs text-white/45 mt-1">
            Configure the Chart of Accounts and how user entries automatically post to double-entry journals.
          </p>
        </div>
        <button
          onClick={handleSave}
          disabled={saving}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-terra text-white text-sm font-semibold hover:opacity-90 disabled:opacity-50"
        >
          <Save size={15} /> {saving ? 'Saving...' : 'Save Configuration'}
        </button>
      </div>

      {/* 1. Payment Source -> Asset Head Mapping */}
      <div className="admin-card space-y-3">
        <h2 className="font-display font-bold text-base">Payment Source → Asset Account</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {Object.entries(sourceMappings).map(([src, code]) => (
            <div key={src} className="space-y-1">
              <label className="text-[11px] uppercase tracking-wider text-white/45">{src}</label>
              <select
                value={code}
                onChange={(e) => setSourceMappings((s) => ({ ...s, [src]: e.target.value }))}
                className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-white"
              >
                {heads.filter((h) => h.type === 'ASSET').map((h) => (
                  <option key={h.code} value={h.code} className="bg-[#13151c]">
                    {h.code} — {h.name}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>

      {/* 2. Default Salary Anchor Rule */}
      <div className="admin-card space-y-3">
        <h2 className="font-display font-bold text-base">Default Salary Anchor Rule</h2>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="text-white/45 block mb-1">Salary Bank Account</label>
            <select
              value={salaryRule.accountCode}
              onChange={(e) => setSalaryRule((r) => ({ ...r, accountCode: e.target.value }))}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-white"
            >
              {heads.filter((h) => h.type === 'ASSET').map((h) => (
                <option key={h.code} value={h.code} className="bg-[#13151c]">{h.code} — {h.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-white/45 block mb-1">Salary Income Head</label>
            <select
              value={salaryRule.incomeAccountCode}
              onChange={(e) => setSalaryRule((r) => ({ ...r, incomeAccountCode: e.target.value }))}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-white"
            >
              {heads.filter((h) => h.type === 'INCOME').map((h) => (
                <option key={h.code} value={h.code} className="bg-[#13151c]">{h.code} — {h.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-white/45 block mb-1">Window Start Day</label>
            <input
              type="number"
              min={1}
              max={28}
              value={salaryRule.windowStartDay}
              onChange={(e) => setSalaryRule((r) => ({ ...r, windowStartDay: Number(e.target.value) }))}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-white"
            />
          </div>
          <div>
            <label className="text-white/45 block mb-1">Window End Day</label>
            <input
              type="number"
              min={1}
              max={31}
              value={salaryRule.windowEndDay}
              onChange={(e) => setSalaryRule((r) => ({ ...r, windowEndDay: Number(e.target.value) }))}
              className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-white"
            />
          </div>
        </div>
      </div>

      {/* 3. Category Keyword -> Ledger Head Mapping */}
      <div className="admin-card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base">Category → Ledger Head Mappings</h2>
          <button
            onClick={() =>
              setCategoryMappings((m) => [...m, { keyword: '', entryType: 'expense', accountCode: '5900' }])
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 text-xs hover:bg-white/15"
          >
            <Plus size={13} /> Add Mapping
          </button>
        </div>
        <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
          {categoryMappings.map((m, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center text-xs">
              <input
                value={m.keyword}
                onChange={(e) =>
                  setCategoryMappings((prev) => prev.map((it, i) => (i === idx ? { ...it, keyword: e.target.value } : it)))
                }
                placeholder="Category keyword (e.g. food)"
                className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-white"
              />
              <select
                value={m.entryType}
                onChange={(e) =>
                  setCategoryMappings((prev) =>
                    prev.map((it, i) => (i === idx ? { ...it, entryType: e.target.value as any } : it)),
                  )
                }
                className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-white"
              >
                <option value="expense" className="bg-[#13151c]">expense</option>
                <option value="income" className="bg-[#13151c]">income</option>
                <option value="savings" className="bg-[#13151c]">savings</option>
                <option value="investment" className="bg-[#13151c]">investment</option>
                <option value="payable" className="bg-[#13151c]">payable</option>
                <option value="receivable" className="bg-[#13151c]">receivable</option>
              </select>
              <select
                value={m.accountCode}
                onChange={(e) =>
                  setCategoryMappings((prev) =>
                    prev.map((it, i) => (i === idx ? { ...it, accountCode: e.target.value } : it)),
                  )
                }
                className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-white"
              >
                {heads.map((h) => (
                  <option key={h.code} value={h.code} className="bg-[#13151c]">
                    {h.code} — {h.name} ({h.type})
                  </option>
                ))}
              </select>
              <button
                onClick={() => setCategoryMappings((prev) => prev.filter((_, i) => i !== idx))}
                className="text-red-400 hover:text-red-300 justify-self-start p-2"
                title="Remove"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      </div>

      {/* 4. Ledger Heads (Chart of Accounts Template) */}
      <div className="admin-card space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display font-bold text-base">Chart of Accounts Template ({heads.length})</h2>
          <button
            onClick={() =>
              setHeads((h) => [...h, { code: '5950', name: 'New Ledger Head', type: 'EXPENSE' }])
            }
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white/10 text-xs hover:bg-white/15"
          >
            <Plus size={13} /> Add Head
          </button>
        </div>
        <div className="space-y-2 max-h-96 overflow-y-auto pr-1">
          {heads.map((h, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-4 gap-2 items-center text-xs">
              <input
                value={h.code}
                onChange={(e) =>
                  setHeads((prev) => prev.map((it, i) => (i === idx ? { ...it, code: e.target.value } : it)))
                }
                className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 font-mono text-white"
              />
              <input
                value={h.name}
                onChange={(e) =>
                  setHeads((prev) => prev.map((it, i) => (i === idx ? { ...it, name: e.target.value } : it)))
                }
                className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-white"
              />
              <select
                value={h.type}
                onChange={(e) =>
                  setHeads((prev) => prev.map((it, i) => (i === idx ? { ...it, type: e.target.value as any } : it)))
                }
                className="rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-white"
              >
                {(['ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'] as const).map((t) => (
                  <option key={t} value={t} className="bg-[#13151c]">{t}</option>
                ))}
              </select>
              {!h.isSystem && (
                <button
                  onClick={() => setHeads((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-red-400 hover:text-red-300 justify-self-start p-2"
                >
                  <Trash2 size={14} />
                </button>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
