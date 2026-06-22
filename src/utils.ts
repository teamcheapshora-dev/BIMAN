import { Transaction, CustomerSummary, DashboardStats } from './types';

// Anchor date for initial load (uses current date from system metadata)
export function getTodayStr(): string {
  // Return YYYY-MM-DD
  const d = new Date();
  
  // To avoid time-zone mismatches during tests, format as local YYYY-MM-DD
  // But if we want 2026-06-22 to be classified as "today", we check if year is 2026
  const year = d.getFullYear();
  // Safe formatting
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// Check if raw date falls into specific filters
export function isWithinDateRange(
  dateStr: string,
  filter: 'today' | '7days' | 'month' | 'custom',
  customStart?: string,
  customEnd?: string,
  anchorDateStr: string = '2026-06-22'
): boolean {
  const dateObj = new Date(dateStr);
  const anchorObj = new Date(anchorDateStr);
  
  // Set times to midnight to compare just dates
  dateObj.setHours(0,0,0,0);
  anchorObj.setHours(0,0,0,0);
  
  const diffTime = anchorObj.getTime() - dateObj.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));

  if (filter === 'today') {
    return dateStr === anchorDateStr;
  }
  
  if (filter === '7days') {
    // 0 is today, up to 7 days in the past (diffDays >= 0 && diffDays < 7)
    return diffDays >= 0 && diffDays < 7;
  }
  
  if (filter === 'month') {
    // This month relative to anchor
    const dateYear = dateObj.getFullYear();
    const dateMonth = dateObj.getMonth();
    const anchorYear = anchorObj.getFullYear();
    const anchorMonth = anchorObj.getMonth();
    return dateYear === anchorYear && dateMonth === anchorMonth;
  }
  
  if (filter === 'custom') {
    if (!customStart || !customEnd) return true;
    const startObj = new Date(customStart);
    const endObj = new Date(customEnd);
    startObj.setHours(0,0,0,0);
    endObj.setHours(0,0,0,0);
    return dateObj >= startObj && dateObj <= endObj;
  }
  
  return true;
}

// Lightweight CSV Parser that respects quotes
export function parseCSV(text: string): string[][] {
  const result: string[][] = [];
  const lines = text.split(/\r?\n/);
  
  for (const line of lines) {
    if (!line.trim()) continue;
    const row: string[] = [];
    let insideQuote = false;
    let entry = '';
    
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"') {
        insideQuote = !insideQuote;
      } else if (char === ',' && !insideQuote) {
        row.push(entry.trim());
        entry = '';
      } else {
        entry += char;
      }
    }
    row.push(entry.trim());
    result.push(row);
  }
  
  return result;
}

// Parse remote CSV data rows and build Transaction objects
export function parseSpreadsheetRows(rows: string[][]): Transaction[] {
  if (rows.length < 2) return [];
  
  const headers = rows[0].map(h => h.trim().toLowerCase());
  
  // Find column indices
  const dateIdx = headers.indexOf('date');
  const partyIdx = headers.indexOf('party name') !== -1 ? headers.indexOf('party name') : headers.findIndex(h => h.includes('party') || h.includes('name'));
  const typeIdx = headers.indexOf('transaction type') !== -1 ? headers.indexOf('transaction type') : headers.findIndex(h => h.includes('type'));
  const amountIdx = headers.indexOf('amount') !== -1 ? headers.indexOf('amount') : headers.findIndex(h => h.includes('amount'));
  const notesIdx = headers.indexOf('notes') !== -1 ? headers.indexOf('notes') : headers.findIndex(h => h.includes('note'));
  const attachIdx = headers.indexOf('attachment link') !== -1 ? headers.indexOf('attachment link') : headers.findIndex(h => h.includes('attach') || h.includes('link'));
  
  // Fallbacks if some headers are missing
  const dIdx = dateIdx !== -1 ? dateIdx : 0;
  const pIdx = partyIdx !== -1 ? partyIdx : 1;
  const tIdx = typeIdx !== -1 ? typeIdx : 2;
  const aIdx = amountIdx !== -1 ? amountIdx : 3;
  const nIdx = notesIdx !== -1 ? notesIdx : 4;
  const atIdx = attachIdx !== -1 ? attachIdx : 5;

  const transactions: Transaction[] = [];
  
  // Skip header row
  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length < 2) continue; // Skip malformed rows
    
    const dateRaw = row[dIdx] || getTodayStr();
    const partyName = row[pIdx] || 'Unknown Customer';
    const transactionType = row[tIdx] || 'Sale';
    
    // Parse numeric amount
    const amountStr = (row[aIdx] || '0').replace(/[^0-9.-]/g, '');
    const amount = parseFloat(amountStr) || 0;
    
    const notes = row[nIdx] || '';
    const attachmentLink = row[atIdx] || '';
    
    // Determine credit vs debit
    const lowerType = transactionType.toLowerCase();
    const isCredit = /receive|receipt|payment|credit|income|received|paid|cash|inward/i.test(lowerType);
    const isDebit = !isCredit;
    
    transactions.push({
      id: `tx-${i}-${partyName.replace(/\s+/g, '-')}`,
      date: dateRaw,
      partyName,
      transactionType,
      amount,
      notes,
      attachmentLink: attachmentLink && attachmentLink.startsWith('http') ? attachmentLink : undefined,
      isDebit,
      isCredit
    });
  }
  
  // Sort from newest to oldest
  return transactions.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
}

// Extract mobile number and clean customer name
export function extractContactInfo(name: string, notes: string): { cleanName: string; mobile: string } {
  let mobile = 'N/A';
  let cleanName = name.trim();
  
  // Match Indian mobile numbers (10 digits, starts with 6-9) or any 10 digit number
  const mobileRegex = /\b([6-9]\d{9})\b/;
  const match = name.match(mobileRegex);
  
  if (match) {
    mobile = match[1];
    // Remove the number and any brackets around it
    cleanName = name
      .replace(match[0], '')
      .replace(/\(\s*\)/, '')
      .replace(/\[\s*\]/, '')
      .replace(/\s+/g, ' ')
      .trim();
  } else {
    // Check in notes
    const notesMatch = notes.match(mobileRegex);
    if (notesMatch) {
      mobile = notesMatch[1];
    }
  }
  
  return { cleanName, mobile };
}

// Group transactions into Customer summaries
export function processCustomerLedgers(transactions: Transaction[]): CustomerSummary[] {
  const customerMap = new Map<string, {
    rawName: string;
    mobile: string;
    transactions: Transaction[];
  }>();
  
  for (const tx of transactions) {
    const key = tx.partyName.trim();
    if (!customerMap.has(key)) {
      const { cleanName, mobile } = extractContactInfo(key, tx.notes);
      customerMap.set(key, {
        rawName: cleanName,
        mobile,
        transactions: []
      });
    }
    customerMap.get(key)!.transactions.push(tx);
  }
  
  const summaries: CustomerSummary[] = [];
  
  customerMap.forEach((data, originalKey) => {
    // Sort transactions for this customer oldest to newest to calculate running balance
    const sortedTx = [...data.transactions].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
    
    let balance = 0;
    const txWithRunningBalance = sortedTx.map(tx => {
      if (tx.isDebit) {
        balance += tx.amount;
      } else {
        balance -= tx.amount;
      }
      return tx;
    });

    // Last transaction date
    const lastDate = sortedTx.length > 0 ? sortedTx[sortedTx.length - 1].date : 'N/A';
    
    summaries.push({
      name: data.rawName || originalKey,
      mobile: data.mobile,
      outstandingBalance: balance,
      lastTransactionDate: lastDate,
      transactionsCount: sortedTx.length,
      transactions: txWithRunningBalance.reverse() // Return newest first for ledger lists
    });
  });
  
  // Default Sort by name ascending
  return summaries.sort((a, b) => a.name.localeCompare(b.name));
}

// Calculate general dashboard items
export function calculateStats(
  transactions: Transaction[],
  customers: CustomerSummary[],
  anchorDateStr: string = '2026-06-22'
): DashboardStats {
  // Outstanding Receivable is the sum of positive balances
  const totalReceivable = customers.reduce((sum, c) => {
    return sum + (c.outstandingBalance > 0 ? c.outstandingBalance : 0);
  }, 0);
  
  // Total Sales Today (Debits created today)
  const totalSalesToday = transactions
    .filter(tx => tx.date === anchorDateStr && tx.isDebit)
    .reduce((sum, tx) => sum + tx.amount, 0);
    
  // Total Money Received Today (Credits received today)
  const totalMoneyReceivedToday = transactions
    .filter(tx => tx.date === anchorDateStr && tx.isCredit)
    .reduce((sum, tx) => sum + tx.amount, 0);
    
  const lastTransaction = transactions.length > 0 ? transactions[0] : null;

  return {
    totalReceivable,
    totalSalesToday,
    totalMoneyReceivedToday,
    totalCustomers: customers.length,
    totalTransactions: transactions.length,
    lastSyncedTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
    lastTransaction
  };
}

// Generate fallback Mock Data if Spreadsheet lacks items or offline
export function getMockTransactions(): Transaction[] {
  const mockNames = [
    "Rajesh Kumar (9876543210)",
    "Anjali Sharma",
    "Mukesh Gupta (7890123456)",
    "Vikram Singh",
    "Siddharth Patel"
  ];

  return [
    {
      id: "mock-1",
      date: "2026-06-22",
      partyName: "Rajesh Kumar (9876543210)",
      transactionType: "Sale",
      amount: 12000,
      notes: "Delivered customized goods batch A",
      isDebit: true,
      isCredit: false
    },
    {
      id: "mock-2",
      date: "2026-06-22",
      partyName: "Rajesh Kumar (9876543210)",
      transactionType: "Payment Received",
      amount: 2000,
      notes: "Part payment via GPay",
      isDebit: false,
      isCredit: true
    },
    {
      id: "mock-3",
      date: "2026-06-21",
      partyName: "Anjali Sharma",
      transactionType: "Sale",
      amount: 5000,
      notes: "Retail supply items",
      isDebit: true,
      isCredit: false
    },
    {
      id: "mock-4",
      date: "2026-06-20",
      partyName: "Mukesh Gupta (7890123456)",
      transactionType: "Sale",
      amount: 2000,
      notes: "Store credits",
      isDebit: true,
      isCredit: false
    },
    {
      id: "mock-5",
      date: "2026-06-19",
      partyName: "Vikram Singh",
      transactionType: "Sale",
      amount: 8500,
      notes: "Invoice #9923",
      isDebit: true,
      isCredit: false
    },
    {
      id: "mock-6",
      date: "2026-06-18",
      partyName: "Vikram Singh",
      transactionType: "Payment Received",
      amount: 8500,
      notes: "Full payment cash",
      isDebit: false,
      isCredit: true
    },
    {
      id: "mock-7",
      date: "2026-06-15",
      partyName: "Siddharth Patel",
      transactionType: "Payment Received",
      amount: 1500,
      notes: "Advance payment",
      isDebit: false,
      isCredit: true
    }
  ];
}
