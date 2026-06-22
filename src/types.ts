export interface Transaction {
  id: string; // Unique ID (e.g., hash or index)
  date: string; // YYYY-MM-DD
  partyName: string;
  transactionType: string; // "Sale", "Payment", etc.
  amount: number;
  notes: string;
  attachmentLink?: string;
  isDebit: boolean;  // Increases receivable (e.g., Sale)
  isCredit: boolean; // Decreases receivable (e.g., Payment / Received)
}

export interface CustomerSummary {
  name: string;
  mobile: string;
  outstandingBalance: number;
  lastTransactionDate: string;
  transactionsCount: number;
  transactions: Transaction[];
}

export interface DashboardStats {
  totalReceivable: number;
  totalSalesToday: number;
  totalMoneyReceivedToday: number;
  totalCustomers: number;
  totalTransactions: number;
  lastSyncedTime: string;
  lastTransaction: Transaction | null;
}

export type DateFilterType = 'today' | '7days' | 'month' | 'custom';
