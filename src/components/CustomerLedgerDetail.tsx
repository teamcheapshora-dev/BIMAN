import { useState } from 'react';
import { CustomerSummary, DateFilterType, Transaction } from '../types';
import { Calendar, Phone, Share2, Printer, Search, ArrowLeft, Plus, ExternalLink } from 'lucide-react';
import StatementPreview from './StatementPreview';

interface CustomerLedgerDetailProps {
  customer: CustomerSummary;
  onBack: () => void;
  anchorDateStr: string;
}

export default function CustomerLedgerDetail({
  customer,
  onBack,
  anchorDateStr,
}: CustomerLedgerDetailProps) {
  const [dateFilter, setDateFilter] = useState<DateFilterType>('month');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showStatement, setShowStatement] = useState(false);
  
  // Local searching inside notes/types for this specific ledger
  const [txSearch, setTxSearch] = useState('');

  // Date filtering logic relative to anchorDateStr
  const satisfiesFilter = (tx: Transaction) => {
    // Basic text search match
    if (txSearch) {
      const query = txSearch.toLowerCase();
      const matchesNotes = tx.notes?.toLowerCase().includes(query);
      const matchesType = tx.transactionType.toLowerCase().includes(query);
      const matchesAmount = tx.amount.toString().includes(query);
      if (!matchesNotes && !matchesType && !matchesAmount) return false;
    }

    const txDate = new Date(tx.date);
    const anchor = new Date(anchorDateStr);
    txDate.setHours(0,0,0,0);
    anchor.setHours(0,0,0,0);

    const diffDays = Math.ceil((anchor.getTime() - txDate.getTime()) / (1000 * 60 * 60 * 24));

    if (dateFilter === 'today') {
      return tx.date === anchorDateStr;
    } else if (dateFilter === '7days') {
      return diffDays >= 0 && diffDays < 7;
    } else if (dateFilter === 'month') {
      return txDate.getFullYear() === anchor.getFullYear() && txDate.getMonth() === anchor.getMonth();
    } else if (dateFilter === 'custom') {
      if (!customStartDate || !customEndDate) return true;
      const start = new Date(customStartDate);
      const end = new Date(customEndDate);
      start.setHours(0,0,0,0);
      end.setHours(0,0,0,0);
      return txDate >= start && txDate <= end;
    }
    return true;
  };

  // Keep transactions in reversed order (oldest to newest) to calculate running balances correctly
  const chronologicalTx = [...customer.transactions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  
  let currentBalance = 0;
  const withRunningBalances = chronologicalTx.map(tx => {
    if (tx.isDebit) {
      currentBalance += tx.amount;
    } else {
      currentBalance -= tx.amount;
    }
    return {
      ...tx,
      runningBalance: currentBalance
    };
  });

  // Now, filter them for active selection and re-reverse to show newest first!
  const filteredTxs = withRunningBalances.filter(satisfiesFilter).reverse();

  return (
    <div className="space-y-6">
      {/* Detail Header area */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 dark:border-slate-800 pb-5">
        <div className="flex items-center gap-3">
          <button
            onClick={onBack}
            className="p-2 -ml-2 rounded-xl text-slate-500 hover:text-slate-800 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
            id="back-ledger-btn"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <h1 className="text-xl font-display font-bold text-slate-900 dark:text-white">
              {customer.name}
            </h1>
            <div className="flex items-center gap-2 mt-1 text-slate-500 dark:text-slate-400 text-xs">
              <Phone className="w-3 h-3 text-slate-400" />
              <span>{customer.mobile !== 'N/A' ? `+91 ${customer.mobile}` : 'No Contact Info'}</span>
            </div>
          </div>
        </div>

        {/* Action Board */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowStatement(true)}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 dark:bg-blue-950/40 dark:text-blue-300 rounded-xl hover:bg-blue-100/70 transition-colors cursor-pointer border border-blue-100 dark:border-0"
            id="show-statement-btn"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Statement PDF</span>
          </button>

          {customer.mobile !== 'N/A' && (
            <a
              href={`https://api.whatsapp.com/send?phone=91${customer.mobile}`}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 dark:text-emerald-300 rounded-xl hover:bg-emerald-100/70 transition-colors cursor-pointer border border-emerald-100 dark:border-0"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>WhatsApp Chat</span>
            </a>
          )}
        </div>
      </div>

      {/* Metric Dashboard Box */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {/* Outstanding Balance */}
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 p-4 rounded-2xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase block">
            Outstanding Net
          </span>
          <p
            className={`text-xl font-bold font-mono mt-1 ${
              customer.outstandingBalance > 0
                ? 'text-rose-600 dark:text-rose-400'
                : customer.outstandingBalance === 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-slate-600 dark:text-slate-350'
            }`}
          >
            ₹{customer.outstandingBalance.toLocaleString('en-IN')}
          </p>
          <span className="text-[10px] font-medium text-slate-400 mt-1 block">
            {customer.outstandingBalance > 0 ? 'Pending collection' : customer.outstandingBalance === 0 ? 'Fully settled' : 'Advance Credit'}
          </span>
        </div>

        {/* Total Debit volume */}
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 p-4 rounded-2xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase block">
            Sales (Debited)
          </span>
          <p className="text-xl font-bold font-mono text-slate-800 dark:text-slate-200 mt-1">
            ₹{customer.transactions.filter(t => t.isDebit).reduce((s,t) => s + t.amount, 0).toLocaleString('en-IN')}
          </p>
          <span className="text-[10px] font-medium text-slate-400 mt-1 block">
            Accumulated Purchases
          </span>
        </div>

        {/* Total Credit volume */}
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 p-4 rounded-2xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase block">
            Money Recv (Credited)
          </span>
          <p className="text-xl font-bold font-mono text-slate-800 dark:text-slate-200 mt-1">
            ₹{customer.transactions.filter(t => t.isCredit).reduce((s,t) => s + t.amount, 0).toLocaleString('en-IN')}
          </p>
          <span className="text-[10px] font-medium text-slate-400 mt-1 block">
            Accumulated Receipts
          </span>
        </div>

        {/* Total Transactions counts */}
        <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 p-4 rounded-2xl shadow-xs">
          <span className="text-[10px] text-slate-400 font-semibold tracking-wider uppercase block">
            Entries count
          </span>
          <p className="text-xl font-bold font-mono text-slate-800 dark:text-slate-200 mt-1">
            {customer.transactionsCount}
          </p>
          <span className="text-[10px] font-medium text-slate-400 mt-1 block">
            Total historical records
          </span>
        </div>
      </div>

      {/* Date Filter & Internal Search Panels */}
      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-4 rounded-2xl shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          {/* Internal search filter */}
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-slate-400" />
            <input
              type="text"
              placeholder="Search by notes or amount..."
              value={txSearch}
              onChange={(e) => setTxSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 border border-slate-200 dark:border-slate-700 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 focus:outline-hidden focus:border-blue-500 focus:bg-white text-slate-800 dark:text-slate-250 transition-colors"
            />
          </div>

          {/* Date Filter Selection Pills */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-slate-400 font-medium select-none">Period:</span>
            {(['today', '7days', 'month', 'custom'] as const).map((filter) => (
              <button
                key={filter}
                onClick={() => setDateFilter(filter)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all ${
                  dateFilter === filter
                    ? 'bg-blue-600 text-white shadow-xs'
                    : 'bg-slate-50 dark:bg-slate-950 text-slate-500 hover:text-slate-900 dark:hover:text-slate-200 border border-slate-200/50 dark:border-slate-800'
                }`}
              >
                {filter === 'today' && 'Today'}
                {filter === '7days' && 'Last 7 Days'}
                {filter === 'month' && 'This Month'}
                {filter === 'custom' && 'Custom Range'}
              </button>
            ))}
          </div>
        </div>

        {/* Custom date range fields when custom selected */}
        {dateFilter === 'custom' && (
          <div className="flex items-center gap-3 p-3 bg-slate-50 dark:bg-slate-950/50 rounded-xl animate-fade-in border border-slate-100 dark:border-slate-800/40">
            <Calendar className="w-4 h-4 text-slate-400" />
            <span className="text-xs text-slate-500 font-medium">Range:</span>
            <input
              type="date"
              value={customStartDate}
              onChange={(e) => setCustomStartDate(e.target.value)}
              className="px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-xs bg-white dark:bg-slate-900 text-slate-800 dark:text-white"
            />
            <span className="text-xs text-slate-400">to</span>
            <input
              type="date"
              value={customEndDate}
              onChange={(e) => setCustomEndDate(e.target.value)}
              className="px-2 py-1.5 border border-slate-200 dark:border-slate-700 rounded-lg text-xs bg-white dark:bg-slate-900 text-slate-800 dark:text-white"
            />
          </div>
        )}
      </div>

      {/* Detailed Ledger list */}
      <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-100 dark:border-slate-800">
          <span className="font-display font-semibold text-sm text-slate-800 dark:text-white">
            Customer Ledger Timeline
          </span>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800/50">
          {filteredTxs.length === 0 ? (
            <div className="p-12 text-center text-slate-400 dark:text-slate-500 font-medium">
              No ledger entries correspond to this query.
            </div>
          ) : (
            filteredTxs.map((tx) => (
              <div
                key={tx.id}
                className="p-4 flex items-center justify-between hover:bg-slate-50/50 dark:hover:bg-slate-900/40 transition-colors"
              >
                {/* Left col: Date & Description */}
                <div className="space-y-1.5 flex-1 min-w-0 pr-4">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-mono text-slate-400 dark:text-slate-500 bg-slate-50 dark:bg-slate-950 px-2 py-0.5 rounded-sm">
                      {tx.date}
                    </span>
                    <span
                      className={`text-[9px] uppercase tracking-wider font-bold px-1.5 py-0.5 rounded-sm ${
                        tx.isDebit
                          ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/20 dark:text-rose-350'
                          : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/20 dark:text-emerald-350'
                      }`}
                    >
                      {tx.isDebit ? 'Sale' : 'Received'}
                    </span>
                  </div>

                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {tx.notes || tx.transactionType}
                  </p>

                  {/* Attachment link if present */}
                  {tx.attachmentLink && (
                    <a
                      href={tx.attachmentLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[10px] text-blue-600 hover:text-blue-700 font-medium mt-1 group"
                    >
                      <span>View Receipt (G-Drive)</span>
                      <ExternalLink className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                    </a>
                  )}
                </div>

                {/* Right col: Amount (Red if Sale/Debit, Green if Payment/Credit) & Running balance */}
                <div className="text-right whitespace-nowrap pl-4">
                  <span
                    className={`text-sm font-bold font-mono ${
                      tx.isDebit ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {tx.isDebit ? '+' : '-'} ₹{tx.amount.toLocaleString('en-IN')}
                  </span>
                  <p className="text-[10px] text-slate-400 font-mono mt-0.5">
                    Bal: ₹{tx.runningBalance.toLocaleString('en-IN')}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* PDF Generation overlay */}
      {showStatement && (
        <StatementPreview
          customer={customer}
          dateFilter={dateFilter}
          customStartDate={customStartDate}
          customEndDate={customEndDate}
          onClose={() => setShowStatement(false)}
        />
      )}
    </div>
  );
}
