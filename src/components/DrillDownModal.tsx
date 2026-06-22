import { useState } from 'react';
import { Transaction, CustomerSummary } from '../types';
import { Search, ArrowUpDown, X, User, ArrowRight, ExternalLink, MessageCircle } from 'lucide-react';

interface DrillDownModalProps {
  type: 'receivables' | 'sales_today' | 'payments_today' | 'last_transaction';
  stats: {
    totalReceivable: number;
    totalSalesToday: number;
    totalMoneyReceivedToday: number;
  };
  transactions: Transaction[];
  customers: CustomerSummary[];
  anchorDateStr: string;
  onSelectCustomer: (customerName: string) => void;
  onClose: () => void;
}

export default function DrillDownModal({
  type,
  stats,
  transactions,
  customers,
  anchorDateStr,
  onSelectCustomer,
  onClose,
}: DrillDownModalProps) {
  // Receivables search and sort state
  const [customerSearch, setCustomerSearch] = useState('');
  const [sortByHighest, setByHighest] = useState(true);

  // Today's Sales Today
  const salesToday = transactions.filter(tx => tx.date === anchorDateStr && tx.isDebit);

  // Today's Payments Received Today
  const paymentsToday = transactions.filter(tx => tx.date === anchorDateStr && tx.isCredit);

  // Last transaction
  const lastTx = transactions.length > 0 ? transactions[0] : null;

  // Filter & sort outstanding receivables
  const filteredReceivablesList = customers
    .filter(c => c.outstandingBalance > 0)
    .filter(c => {
      const q = customerSearch.toLowerCase();
      return c.name.toLowerCase().includes(q) || c.mobile.includes(q);
    })
    .sort((a, b) => {
      if (sortByHighest) {
        return b.outstandingBalance - a.outstandingBalance;
      } else {
        return a.name.localeCompare(b.name);
      }
    });

  // Render content according to drill down type
  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center p-4 bg-slate-900/55 backdrop-blur-xs">
      <div className="w-full max-w-lg bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[85vh] overflow-hidden animate-scale-up">
        
        {/* Header toolbar */}
        <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <h3 className="font-display font-bold text-slate-900 dark:text-white">
              {type === 'receivables' && 'Outstanding Receivables'}
              {type === 'sales_today' && "Today's Sales Entries"}
              {type === 'payments_today' && "Today's Received Payments"}
              {type === 'last_transaction' && 'Most Recent Transaction'}
            </h3>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">
              {type === 'receivables' && `Total Amount: ₹${stats.totalReceivable.toLocaleString('en-IN')}`}
              {type === 'sales_today' && `Total: ₹${stats.totalSalesToday.toLocaleString('en-IN')}`}
              {type === 'payments_today' && `Total: ₹${stats.totalMoneyReceivedToday.toLocaleString('en-IN')}`}
              {type === 'last_transaction' && 'Full metadata drilldown'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400"
            id="close-drilldown-btn"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Core items body scroll */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          
          {/* 1. Outstanding Receivables Drilldown */}
          {type === 'receivables' && (
            <div className="space-y-4">
              {/* Controls bar inside receivables */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="absolute left-2.5 top-2.5 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search customer outstanding..."
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    className="w-full pl-8.5 pr-3 py-1.5 border border-slate-200 dark:border-slate-800 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 focus:outline-hidden text-slate-800 dark:text-white"
                  />
                </div>
                <button
                  onClick={() => setByHighest(!sortByHighest)}
                  className="p-2 border border-slate-200 dark:border-slate-800 rounded-xl hover:bg-slate-50 dark:hover:bg-slate-950 text-slate-500 dark:text-slate-400 flex items-center gap-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  title="Toggle sort direction"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-blue-600" />
                  <span>{sortByHighest ? 'Highest outstanding' : 'Alphabetical'}</span>
                </button>
              </div>

              {/* Items List */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800/55 rounded-xl border border-slate-100 dark:border-slate-800 max-h-[50vh] overflow-y-auto">
                {filteredReceivablesList.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-400 font-medium">
                    No customers with outstanding balance match the search.
                  </div>
                ) : (
                  filteredReceivablesList.map((c) => (
                    <button
                      key={c.name}
                      onClick={() => {
                        onSelectCustomer(c.name);
                        onClose();
                      }}
                      className="w-full p-3 flex items-center justify-between hover:bg-slate-50/70 dark:hover:bg-slate-950/20 text-left transition-colors cursor-pointer group"
                    >
                      <div className="min-w-0 pr-4">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-blue-600 transition-colors">
                          {c.name}
                        </span>
                        <p className="text-[10px] font-mono text-slate-400 mt-0.5">
                          Mobile: {c.mobile !== 'N/A' ? `+91 ${c.mobile}` : 'N/A'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-bold font-mono text-xs text-rose-600 dark:text-rose-450 bg-rose-50/50 dark:bg-rose-950/20 px-2 py-1 rounded-md">
                          ₹{c.outstandingBalance.toLocaleString('en-IN')}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5 text-slate-350 group-hover:translate-x-0.5 transition-transform" />
                      </div>
                    </button>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 2. Today's Sales Entries Drilldown */}
          {type === 'sales_today' && (
            <div className="space-y-2">
              <span className="text-[10px] uppercase font-semibold tracking-wider text-slate-400 block mb-2">
                Sale / Debit records created on {anchorDateStr}
              </span>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/55 rounded-xl border border-slate-100 dark:border-slate-800">
                {salesToday.length === 0 ? (
                  <div className="p-12 text-center text-xs text-slate-400 font-medium whitespace-pre-line">
                    No Sales entries registered for today yet.
                  </div>
                ) : (
                  salesToday.map((tx) => (
                    <div
                      key={tx.id}
                      onClick={() => {
                        onSelectCustomer(tx.partyName);
                        onClose();
                      }}
                      className="p-3.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-950/20 cursor-pointer text-left transition-colors group"
                    >
                      <div className="min-w-0 pr-3">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-blue-600">
                          {tx.partyName}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-0.5 max-w-[280px] truncate italic">
                          {tx.notes || 'Purchased goods batch'}
                        </p>
                      </div>
                      <span className="font-bold font-mono text-xs text-rose-600 dark:text-rose-400 pr-1">
                        +₹{tx.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 3. Today's Payments Received Drilldown */}
          {type === 'payments_today' && (
            <div className="space-y-2">
              <span className="text-[10px] uppercase font-semibold tracking-wider text-slate-400 block mb-2">
                Payment / Credit records received on {anchorDateStr}
              </span>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/55 rounded-xl border border-slate-100 dark:border-slate-800">
                {paymentsToday.length === 0 ? (
                  <div className="p-12 text-center text-xs text-slate-400 font-medium">
                    No payments credited for today yet.
                  </div>
                ) : (
                  paymentsToday.map((tx) => (
                    <div
                      key={tx.id}
                      onClick={() => {
                        onSelectCustomer(tx.partyName);
                        onClose();
                      }}
                      className="p-3.5 flex items-center justify-between hover:bg-slate-50 dark:hover:bg-slate-950/20 cursor-pointer text-left transition-colors group"
                    >
                      <div className="min-w-0 pr-3">
                        <span className="text-xs font-bold text-slate-800 dark:text-slate-100 group-hover:text-blue-600">
                          {tx.partyName}
                        </span>
                        <p className="text-[10px] text-slate-400 mt-0.5 max-w-[280px] truncate italic">
                          {tx.notes || 'Payment settlement entry'}
                        </p>
                      </div>
                      <span className="font-bold font-mono text-xs text-emerald-600 dark:text-emerald-400 pr-1 border-0">
                        -₹{tx.amount.toLocaleString('en-IN')}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* 4. Last Transaction Detailed View */}
          {type === 'last_transaction' && (
            <div className="space-y-4">
              {lastTx ? (
                <div className="space-y-4">
                  {/* Summary card inside last_transaction */}
                  <div className="p-4 bg-slate-50 dark:bg-slate-950 border border-slate-100 dark:border-slate-800 rounded-xl space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] uppercase tracking-wider font-bold text-slate-400 block">
                        Record Metadata
                      </span>
                      <span
                        className={`text-[9px] uppercase tracking-widest font-bold px-2 py-0.5 rounded-full ${
                          lastTx.isDebit
                            ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/25 dark:text-rose-350'
                            : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/25 dark:text-emerald-350'
                        }`}
                      >
                        {lastTx.isDebit ? 'Debit sale' : 'Credit pay'}
                      </span>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-400">Account Party:</span>
                        <p
                          onClick={() => {
                            onSelectCustomer(lastTx.partyName);
                            onClose();
                          }}
                          className="font-bold text-slate-800 dark:text-white hover:text-blue-600 transition-colors cursor-pointer inline-flex items-center gap-1"
                        >
                          <span>{lastTx.partyName}</span>
                        </p>
                      </div>

                      <div>
                        <span className="text-slate-400">Logged On:</span>
                        <p className="font-mono font-medium text-slate-800 dark:text-white mt-0.5">
                          {lastTx.date}
                        </p>
                      </div>

                      <div>
                        <span className="text-slate-400">Amount Column:</span>
                        <p className="font-mono font-bold text-slate-800 dark:text-white mt-0.5 text-sm">
                          ₹{lastTx.amount.toLocaleString('en-IN')}
                        </p>
                      </div>

                      <div>
                        <span className="text-slate-400">Transaction Type:</span>
                        <p className="font-medium text-slate-800 dark:text-white mt-0.5">
                          {lastTx.transactionType}
                        </p>
                      </div>
                    </div>

                    {lastTx.notes && (
                      <div className="border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
                        <span className="text-slate-400">Attached memo description:</span>
                        <p className="italic text-slate-700 dark:text-slate-350 mt-1">
                          "{lastTx.notes}"
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Attachment links */}
                  {lastTx.attachmentLink && (
                    <div className="p-3.5 bg-blue-50/20 dark:bg-blue-950/10 border border-blue-50 dark:border-blue-900/50 rounded-xl text-xs flex justify-between items-center">
                      <div>
                        <span className="font-semibold text-slate-700 dark:text-slate-300">File Attachment (Receipt)</span>
                        <p className="text-[10px] text-slate-400 mt-0.5">Stored inside Google Drive</p>
                      </div>
                      <a
                        href={lastTx.attachmentLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="p-1 px-3 bg-blue-600 text-white rounded-lg text-[10px] font-semibold hover:bg-blue-700 flex items-center gap-1 text-center"
                      >
                        <span>Open Drive</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    </div>
                  )}

                  <button
                    onClick={() => {
                      onSelectCustomer(lastTx.partyName);
                      onClose();
                    }}
                    className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs rounded-xl flex items-center justify-center gap-2 shadow-xs transition-colors cursor-pointer"
                  >
                    <span>Inspect Full Party Ledger</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <div className="p-8 text-center text-xs text-slate-400 font-medium">
                  No transaction recorded in spreadsheet directory.
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
