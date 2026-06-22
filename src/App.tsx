import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plane,
  RefreshCw,
  Sun,
  Moon,
  Search,
  Plus,
  Phone,
  ChevronRight,
  TrendingUp,
  Receipt,
  Users,
  Shuffle,
  FileSpreadsheet,
  AlertTriangle,
  History,
  Clock,
  ArrowUpRight,
  ArrowDownLeft,
  X
} from 'lucide-react';
import { Transaction, CustomerSummary, DashboardStats, DateFilterType } from './types';
import {
  parseCSV,
  parseSpreadsheetRows,
  processCustomerLedgers,
  calculateStats,
  getMockTransactions,
  getTodayStr
} from './utils';
import CustomerLedgerDetail from './components/CustomerLedgerDetail';
import DrillDownModal from './components/DrillDownModal';

export default function App() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [customers, setCustomers] = useState<CustomerSummary[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  
  // App views
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerSummary | null>(null);
  const [drillDownType, setDrillDownType] = useState<'receivables' | 'sales_today' | 'payments_today' | 'last_transaction' | null>(null);

  // Layout Filters
  const [globalSearch, setGlobalSearch] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [syncStatus, setSyncStatus] = useState<'synced' | 'local' | 'error'>('synced');
  const [errorMessage, setErrorMessage] = useState('');

  // Pull-to-refresh mobile gesture simulated states
  const [pullDist, setPullDist] = useState(0);
  const [isPullGestureActive, setIsPullGestureActive] = useState(false);
  const touchStartY = useRef(0);

  // Color Theme context
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const stored = localStorage.getItem('biman_dark_mode');
    if (stored) return stored === 'true';
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  // Theme effect
  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    localStorage.setItem('biman_dark_mode', String(isDarkMode));
  }, [isDarkMode]);

  // Load Initial Data with Client-Side Cache Priority
  useEffect(() => {
    // 1. Initial State: read from offline Local Storage cache
    const cachedData = localStorage.getItem('biman_ledger_cache_v1');
    if (cachedData) {
      try {
        const parsedTxs = JSON.parse(cachedData) as Transaction[];
        processAndSetData(parsedTxs);
        setSyncStatus('local');
      } catch (err) {
        // Corrupted cache, load dummy data
        const mock = getMockTransactions();
        processAndSetData(mock);
      }
    } else {
      // First boot: preset mock transactions so page is never unpolished or empty
      const mock = getMockTransactions();
      processAndSetData(mock);
      setSyncStatus('local');
    }

    // 2. Fetch remote values immediately in background
    fetchGoogleSheetData();
  }, []);

  // Set transactions, compute customers summary and aggregate statistics
  const processAndSetData = (txList: Transaction[], timestampStr?: string) => {
    const sorted = [...txList].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
    setTransactions(sorted);
    
    const clientLedgers = processCustomerLedgers(sorted);
    setCustomers(clientLedgers);
    
    // Compute general stats anchor on '2026-06-22' to accommodate the prompt specs 
    const currentStats = calculateStats(sorted, clientLedgers, '2026-06-22');
    
    if (timestampStr) {
      currentStats.lastSyncedTime = timestampStr;
    } else if (stats) {
      currentStats.lastSyncedTime = stats.lastSyncedTime;
    }
    
    setStats(currentStats);
  };

  // Safe Google Sheet API Parser (Fetches client-ready CSV)
  const fetchGoogleSheetData = async () => {
    setIsRefreshing(true);
    setErrorMessage('');
    
    const CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSPxtyHwxQtbQ0YvPyxHou0Yhd_yNqUqAO3T1VN17y106Id6O0fzz0_cof8o5bPqD_nGwk1kXULMZfE/pub?output=csv';
    
    try {
      const res = await fetch(CSV_URL);
      if (!res.ok) {
        throw new Error(`Failed to fetch custom CSV spreadsheet, status code: ${res.status}`);
      }
      
      const rawCsvText = await res.text();
      const parsedRows = parseCSV(rawCsvText);
      const fetchedTxs = parseSpreadsheetRows(parsedRows);
      
      if (fetchedTxs.length === 0) {
        throw new Error('Spreadsheet returned empty rows list or header mismatch.');
      }
      
      // Update store state and cache offline
      const nowStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      processAndSetData(fetchedTxs, nowStr);
      localStorage.setItem('biman_ledger_cache_v1', JSON.stringify(fetchedTxs));
      setSyncStatus('synced');
    } catch (err: any) {
      console.warn('Google sheets background fetching bypassed, retaining cached or preset ledger items:', err.message);
      setErrorMessage(err.message || 'Error sync spreadsheet server. Using local offline cache data.');
      setSyncStatus('error');
    } finally {
      setIsRefreshing(false);
    }
  };

  // Pull-to-refresh gesture listeners (Mobile responsive)
  const handleTouchStart = (e: React.TouchEvent) => {
    if (window.scrollY === 0) {
      touchStartY.current = e.touches[0].clientY;
      setIsPullGestureActive(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (!isPullGestureActive) return;
    const currentY = e.touches[0].clientY;
    const diff = currentY - touchStartY.current;
    
    if (diff > 0) {
      // Damped pull distance logic capped at 85px
      setPullDist(Math.min(diff * 0.35, 85));
    }
  };

  const handleTouchEnd = () => {
    if (!isPullGestureActive) return;
    if (pullDist > 65) {
      fetchGoogleSheetData();
    }
    setPullDist(0);
    setIsPullGestureActive(false);
  };

  // Custom drill-down router when selectedCustomer name matches
  const handleSelectCustomerByName = (name: string) => {
    const found = customers.find(c => c.name.toLowerCase() === name.toLowerCase());
    if (found) {
      setSelectedCustomer(found);
    }
  };

  // Sync selectedCustomer reference back when transaction lists update
  useEffect(() => {
    if (selectedCustomer) {
      const refreshed = customers.find(c => c.name === selectedCustomer.name);
      if (refreshed) {
        setSelectedCustomer(refreshed);
      }
    }
  }, [customers]);

  // Clients list searching
  const filteredCustomers = customers.filter(c => {
    const q = globalSearch.toLowerCase();
    return c.name.toLowerCase().includes(q) || c.mobile.includes(q);
  });

  return (
    <div
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEnd}
      className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors duration-200"
    >
      {/* Pull-to-Refresh visual container banner */}
      <div
        style={{ height: `${pullDist}px` }}
        className="overflow-hidden bg-blue-600 text-white flex items-center justify-center transition-all duration-75 no-print"
      >
        <div className="flex items-center gap-2 text-xs font-semibold select-none">
          <RefreshCw className={`w-4 h-4 ${pullDist > 65 ? 'rotate-180 animate-spin' : ''} transition-transform duration-200`} />
          <span>{pullDist > 65 ? 'Release to Sync Data' : 'Pull down to refresh'}</span>
        </div>
      </div>

      {/* Main Top Header Navigation */}
      <header className="sticky top-0 z-30 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xs border-b border-slate-100 dark:border-slate-800 shadow-xs px-4 py-3 no-print">
        <div className="max-w-4xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-md shadow-blue-500/20">
              <Plane className="w-5.5 h-5.5 leading-none rotate-45 transform" />
            </div>
            <div>
              <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white uppercase block">
                BIMAN
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-medium font-mono leading-none flex items-center gap-1 mt-0.5">
                <Clock className="w-3 h-3" />
                <span>Synced: {stats?.lastSyncedTime || 'Loading..'}</span>
              </span>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Sync status identifier indicator */}
            <div className="flex items-center gap-2 mr-1">
              {syncStatus === 'synced' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-100 dark:border-0 hover:opacity-85 transition-opacity">
                  <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-pulse" />
                  <span>Synced</span>
                </span>
              )}
              {syncStatus === 'local' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-blue-50 dark:bg-blue-950/45 text-blue-700 dark:text-blue-300 border border-blue-100 dark:border-0">
                  <span className="w-1.5 h-1.5 bg-blue-500 rounded-full" />
                  <span>Offline cache</span>
                </span>
              )}
              {syncStatus === 'error' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-100 dark:border-0">
                  <AlertTriangle className="w-3 h-3 text-rose-600" />
                  <span>Failed sync</span>
                </span>
              )}
            </div>

            {/* Refresh Sync Button */}
            <button
              onClick={fetchGoogleSheetData}
              disabled={isRefreshing}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 bg-slate-50 hover:bg-slate-100/80 dark:bg-slate-800 dark:hover:bg-slate-700 transition-all cursor-pointer relative"
              title="Refresh ledger database"
              id="refresh-sync-btn"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin text-blue-600' : ''}`} />
            </button>

            {/* Light / Dark Mode selector */}
            <button
              onClick={() => setIsDarkMode(!isDarkMode)}
              className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 bg-slate-50 hover:bg-slate-100/80 dark:bg-slate-800 dark:hover:bg-slate-700 transition-all cursor-pointer"
              title="Toggle color theme"
              id="theme-toggle-btn"
            >
              {isDarkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main scrolling core contents wrapper */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 space-y-6 pb-24">
        
        {/* Error notification banner if spreadsheet fails */}
        {errorMessage && (
          <div className="p-3 bg-rose-50 dark:bg-rose-950/20 border border-rose-100 dark:border-rose-900/40 rounded-xl text-xs text-rose-700 dark:text-rose-350 flex items-start gap-2.5 animate-fade-in no-print">
            <AlertTriangle className="w-4 h-4 text-rose-600 mt-0.5 shrink-0" />
            <div className="flex-1">
              <p className="font-semibold">Connectivity Sync Issue</p>
              <p className="mt-0.5 text-slate-500 dark:text-slate-400">{errorMessage}</p>
            </div>
            <button onClick={() => setErrorMessage('')} className="p-0.5 hover:bg-rose-100 rounded-sm">
              <X className="w-3.5 h-3.5 text-rose-700" />
            </button>
          </div>
        )}

        {/* Dynamic Route Router: Ledger Detail Panel vs Dashboard Summary Grid */}
        <AnimatePresence mode="wait">
          {selectedCustomer ? (
            <motion.div
              key="detail"
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.15 }}
            >
              <CustomerLedgerDetail
                customer={selectedCustomer}
                anchorDateStr="2026-06-22"
                onBack={() => setSelectedCustomer(null)}
              />
            </motion.div>
          ) : (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0, scale: 0.98 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.98 }}
              transition={{ duration: 0.12 }}
              className="space-y-6"
            >
              {/* Dashboard metrics block board */}
              {stats && (
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3.5 no-print">
                  
                  {/* Card 1: Total Receivable (CLICKABLE) */}
                  <button
                    onClick={() => setDrillDownType('receivables')}
                    className="p-4 bg-blue-600 text-white rounded-2xl shadow-md hover:shadow-lg shadow-blue-500/10 text-left cursor-pointer transition-all hover:-translate-y-0.5 duration-200 group relative overflow-hidden flex flex-col justify-between h-[115px] border-0"
                    id="receivables-card"
                  >
                    {/* Visual decor ripple */}
                    <div className="absolute right-0 bottom-0 translate-y-3 translate-x-3 w-16 h-16 bg-white/5 rounded-full group-hover:scale-125 transition-transform" />
                    
                    <span className="text-[10px] uppercase font-semibold text-blue-100 tracking-wider">
                      Total Receivable
                    </span>
                    <div className="mt-1">
                      <p className="text-2.5xl font-bold font-mono tracking-tight">
                        ₹{stats.totalReceivable.toLocaleString('en-IN')}
                      </p>
                      <span className="text-[9px] text-blue-100 font-medium mt-1 inline-flex items-center gap-1">
                        <span>Tap to view customers list</span>
                        <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </button>

                  {/* Card 2: Total Sales Today (CLICKABLE) */}
                  <button
                    onClick={() => setDrillDownType('sales_today')}
                    className="p-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 rounded-2xl shadow-xs text-left cursor-pointer transition-all hover:-translate-y-0.5 hover:bg-slate-50/50 dark:hover:bg-slate-900/60 duration-200 group relative overflow-hidden flex flex-col justify-between h-[115px]"
                    id="sales-today-card"
                  >
                    <span className="text-[10px] uppercase font-semibold text-slate-400 dark:text-slate-500 tracking-wider flex items-center gap-1">
                      <TrendingUp className="w-3.5 h-3.5 text-rose-500" />
                      <span>Sales Today</span>
                    </span>
                    <div className="mt-1">
                      <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
                        ₹{stats.totalSalesToday.toLocaleString('en-IN')}
                      </p>
                      <span className="text-[9px] text-rose-600 dark:text-rose-450 font-semibold mt-1 inline-flex items-center gap-1 select-none">
                        <span>Inspect Today's Sales</span>
                        <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </button>

                  {/* Card 3: Total Money Received Today (CLICKABLE) */}
                  <button
                    onClick={() => setDrillDownType('payments_today')}
                    className="p-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 rounded-2xl shadow-xs text-left cursor-pointer transition-all hover:-translate-y-0.5 hover:bg-slate-50/50 dark:hover:bg-slate-900/60 duration-200 group relative overflow-hidden flex flex-col justify-between h-[115px]"
                    id="received-today-card"
                  >
                    <span className="text-[10px] uppercase font-semibold text-slate-400 dark:text-slate-500 tracking-wider flex items-center gap-1">
                      <Receipt className="w-3.5 h-3.5 text-emerald-500" />
                      <span>Money Received Today</span>
                    </span>
                    <div className="mt-1">
                      <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
                        ₹{stats.totalMoneyReceivedToday.toLocaleString('en-IN')}
                      </p>
                      <span className="text-[9px] text-emerald-600 dark:text-emerald-450 font-semibold mt-1 inline-flex items-center gap-1">
                        <span>Inspect payments</span>
                        <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </button>

                  {/* Card 4: Total Customers (Not directly clickable but shows count) */}
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 rounded-2xl shadow-xs flex flex-col justify-between h-[115px]">
                    <span className="text-[10px] uppercase font-semibold text-slate-400 dark:text-slate-500 tracking-wider flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-blue-500" />
                      <span>Total Customers</span>
                    </span>
                    <div>
                      <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
                        {stats.totalCustomers}
                      </p>
                      <span className="text-[9.5px] text-slate-400 mt-1 block">Registered in sheet directory</span>
                    </div>
                  </div>

                  {/* Card 5: Total Transactions */}
                  <div className="p-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 rounded-2xl shadow-xs flex flex-col justify-between h-[115px]">
                    <span className="text-[10px] uppercase font-semibold text-slate-400 dark:text-slate-500 tracking-wider flex items-center gap-1">
                      <Shuffle className="w-3.5 h-3.5 text-amber-500" />
                      <span>Total Transactions</span>
                    </span>
                    <div>
                      <p className="text-2xl font-bold font-mono text-slate-900 dark:text-white">
                        {stats.totalTransactions}
                      </p>
                      <span className="text-[9.5px] text-slate-400 mt-1 block">Sum of debit and credit entries</span>
                    </div>
                  </div>

                  {/* Card 6: Last Transaction (CLICKABLE) */}
                  <button
                    onClick={() => setDrillDownType('last_transaction')}
                    className="p-4 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 rounded-2xl shadow-xs text-left cursor-pointer transition-all hover:-translate-y-0.5 hover:bg-slate-50/50 dark:hover:bg-slate-900/60 duration-200 group relative overflow-hidden flex flex-col justify-between h-[115px]"
                    id="last-transaction-card"
                  >
                    <span className="text-[10px] uppercase font-semibold text-slate-400 dark:text-slate-500 tracking-wider flex items-center gap-1">
                      <History className="w-3.5 h-3.5 text-purple-500" />
                      <span>Last Transaction</span>
                    </span>
                    <div className="min-w-0">
                      {stats.lastTransaction ? (
                        <div>
                          <p className="text-xs font-bold text-slate-800 dark:text-white truncate">
                            {stats.lastTransaction.partyName}
                          </p>
                          <span className="text-[9.5px] font-mono font-medium text-slate-400 block truncate mt-0.5">
                            ₹{stats.lastTransaction.amount.toLocaleString('en-IN')} via {stats.lastTransaction.transactionType}
                          </span>
                        </div>
                      ) : (
                        <p className="text-xs text-slate-400 italic">No historical records</p>
                      )}
                      <span className="text-[9px] text-blue-600 dark:text-blue-400 font-semibold inline-flex items-center gap-1 mt-1">
                        <span>Deep drill-down</span>
                        <ChevronRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
                      </span>
                    </div>
                  </button>

                </div>
              )}

              {/* Main Ledger Core List Section */}
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800/80 p-3.5 rounded-2xl shadow-xs no-print">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="absolute left-3 top-2.5 w-4.5 h-4.5 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Search accounts name or mobile number..."
                      value={globalSearch}
                      onChange={(e) => setGlobalSearch(e.target.value)}
                      className="w-full pl-9.5 pr-4 py-2 border border-slate-200 dark:border-slate-700/80 rounded-xl text-xs bg-slate-50 dark:bg-slate-950 focus:outline-hidden focus:border-blue-500 focus:bg-white text-slate-800 dark:text-white"
                      id="customer-search-input"
                    />
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-[10px] text-slate-400 font-semibold block uppercase tracking-wider">
                      Timeline Anchored Focus
                    </span>
                    <span className="text-xs font-semibold text-blue-600 dark:text-blue-400 font-mono">
                      June 22, 2026 (Live data stream)
                    </span>
                  </div>
                </div>

                {/* Customers Ledger listing cards */}
                <div className="bg-white dark:bg-slate-900 border border-slate-100 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden no-print">
                  <div className="p-4 border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/30 flex items-center justify-between">
                    <span className="font-display font-semibold text-xs text-slate-400 uppercase tracking-widest block">
                      Party Accounts List
                    </span>
                    <span className="text-[10.5px] font-mono text-slate-400 font-medium">
                      Showing {filteredCustomers.length} accounts
                    </span>
                  </div>

                  <div className="divide-y divide-slate-100 dark:divide-slate-800/40">
                    {filteredCustomers.length === 0 ? (
                      <div className="p-16 text-center text-slate-400 dark:text-slate-500 font-medium">
                        No active client ledgers correspond to that search.
                      </div>
                    ) : (
                      filteredCustomers.map((c) => {
                        const hasPending = c.outstandingBalance > 0;
                        const hasZero = c.outstandingBalance === 0;
                        
                        return (
                          <div
                            key={c.name}
                            onClick={() => setSelectedCustomer(c)}
                            className="p-4 flex items-center justify-between hover:bg-slate-50/70 dark:hover:bg-slate-950/20 cursor-pointer transition-all duration-150 group"
                          >
                            {/* Left Meta: avatar name and phone */}
                            <div className="flex items-center gap-3.5 min-w-0 pr-4">
                              <div
                                className={`w-9.5 h-9.5 rounded-xl flex items-center justify-center font-display text-xs font-semibold shrink-0 uppercase tracking-wider ${
                                  hasPending
                                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/30 dark:text-rose-350'
                                    : hasZero
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-350'
                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                {c.name.slice(0, 2)}
                              </div>
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-slate-800 dark:text-slate-150 group-hover:text-blue-600 transition-colors block truncate">
                                  {c.name}
                                </span>
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-400 dark:text-slate-500 font-medium mt-0.5">
                                  {c.mobile !== 'N/A' && <span className="font-mono">Phone: +91 {c.mobile}</span>}
                                  <span>•</span>
                                  <span>Last Entry: {c.lastTransactionDate}</span>
                                </div>
                              </div>
                            </div>

                            {/* Right outstanding amount indicator */}
                            <div className="flex items-center gap-3 shrink-0 pl-2">
                              <div className="text-right">
                                <span
                                  className={`text-xs font-bold font-mono ${
                                    hasPending
                                      ? 'text-rose-600 dark:text-rose-400'
                                      : hasZero
                                      ? 'text-emerald-600 dark:text-emerald-400'
                                      : 'text-slate-600 dark:text-slate-400'
                                  }`}
                                >
                                  ₹{c.outstandingBalance.toLocaleString('en-IN')}
                                </span>
                                <span className="text-[9px] block text-slate-400 dark:text-slate-500 font-semibold tracking-wider uppercase mt-1">
                                  {hasPending ? 'Pending collection' : hasZero ? 'Settled' : 'Advance Credit'}
                                </span>
                              </div>
                              <ChevronRight className="w-4 h-4 text-slate-300 dark:text-slate-600 group-hover:translate-x-1 transition-transform" />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Floating Action Button for Adding Transactions -> Opens Appscript Link inside a new Tab popup */}
      <div className="fixed bottom-6 right-6 z-40 no-print" id="floating-add-btn">
        <a
          href="https://script.google.com/macros/s/AKfycbz4jjd4jUu-FZEQEPODtjpfspWGj-BTFcRqfHSJJTsQKN8ufXycWk-t7SC3i4oa44PzQQ/exec"
          target="_blank"
          rel="noopener noreferrer"
          className="w-14 h-14 bg-blue-600 hover:bg-blue-700 text-white rounded-full flex items-center justify-center shadow-lg hover:shadow-xl hover:shadow-blue-500/25 transition-all text-center leading-none select-none hover:rotate-90 duration-300 cursor-pointer block"
          title="Log new transaction entry via Appscript"
        >
          <Plus className="w-7 h-7 mx-auto" />
        </a>
      </div>

      {/* Card Click drill-downs modals */}
      {drillDownType && stats && (
        <DrillDownModal
          type={drillDownType}
          stats={stats}
          transactions={transactions}
          customers={customers}
          anchorDateStr="2026-06-22"
          onSelectCustomer={handleSelectCustomerByName}
          onClose={() => setDrillDownType(null)}
        />
      )}
    </div>
  );
}
