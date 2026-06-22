import { useState, useEffect } from 'react';
import { CustomerSummary, DateFilterType } from '../types';
import { Printer, Download, Share2, X, FileText, Plane, Loader2 } from 'lucide-react';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';

// OKLab/OKLCH to RGB Converter Helpers to prevent html2canvas crashing on modern CSS color formats
function oklabToRgb(L: number, a: number, b: number, A: number = 1): string {
  // OKLab to LMS
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;

  // LMS to linear RGB
  const l = l_ * l_ * l_;
  const m = m_ * m_ * m_;
  const s = s_ * s_ * s_;

  const r = +4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bComp = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;

  // Gamma correction to sRGB
  const f = (x: number) => (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
  
  const red = Math.round(Math.max(0, Math.min(1, f(r))) * 255);
  const green = Math.round(Math.max(0, Math.min(1, f(g))) * 255);
  const blue = Math.round(Math.max(0, Math.min(1, f(bComp))) * 255);

  return A === 1 ? `rgb(${red}, ${green}, ${blue})` : `rgba(${red}, ${green}, ${blue}, ${A})`;
}

function oklchToRgb(L: number, C: number, H: number, A: number = 1): string {
  // Convert polar coordinates (C, H) to Cartesian (a, b) in OKLab
  const hRad = (H * Math.PI) / 180;
  const a = C * Math.cos(hRad);
  const b = C * Math.sin(hRad);
  return oklabToRgb(L, a, b, A);
}

const replaceOklch = (css: string): string => {
  return css.replace(/oklch\(([^)]+)\)/gi, (match, content) => {
    try {
      const parts = content.match(/[-.\d]+%?/g);
      if (!parts || parts.length < 3) return 'rgb(59, 130, 246)'; // blue fallback
      
      let L = parseFloat(parts[0]);
      if (parts[0].includes('%')) L = L / 100;
      let C = parseFloat(parts[1]);
      let H = parseFloat(parts[2]);
      
      let A = 1;
      if (parts.length >= 4) {
        A = parseFloat(parts[3]);
        if (parts[3].includes('%')) A = A / 100;
      }
      
      return oklchToRgb(L, C, H, A);
    } catch {
      return 'rgb(59, 130, 246)';
    }
  });
};

const replaceOklab = (css: string): string => {
  return css.replace(/oklab\(([^)]+)\)/gi, (match, content) => {
    try {
      const parts = content.match(/[-.\d]+%?/g);
      if (!parts || parts.length < 3) return 'rgb(59, 130, 246)'; // blue fallback
      
      let L = parseFloat(parts[0]);
      if (parts[0].includes('%')) L = L / 100;
      let a = parseFloat(parts[1]);
      let b = parseFloat(parts[2]);
      
      let A = 1;
      if (parts.length >= 4) {
        A = parseFloat(parts[3]);
        if (parts[3].includes('%')) A = A / 100;
      }
      
      return oklabToRgb(L, a, b, A);
    } catch {
      return 'rgb(59, 130, 246)';
    }
  });
};

interface StatementPreviewProps {
  customer: CustomerSummary;
  dateFilter: DateFilterType;
  customStartDate?: string;
  customEndDate?: string;
  onClose: () => void;
}

export default function StatementPreview({
  customer,
  dateFilter,
  customStartDate,
  customEndDate,
  onClose,
}: StatementPreviewProps) {
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  // Parse date range
  const startDate = dateFilter === 'custom' && customStartDate ? new Date(customStartDate) : null;
  const endDate = dateFilter === 'custom' && customEndDate ? new Date(customEndDate) : null;

  // Filter transactions within selected range
  const filteredTransactions = customer.transactions.filter((tx) => {
    if (!startDate || !endDate) return true;
    const txDate = new Date(tx.date);
    txDate.setHours(0, 0, 0, 0);
    return txDate >= startDate && txDate <= endDate;
  });

  // Calculate Opening and Closing Balances
  // Opening Balance = Sum of all transactions prior to startDate
  let openingBalance = 0;
  if (startDate) {
    openingBalance = customer.transactions
      .filter((tx) => {
        const txDate = new Date(tx.date);
        txDate.setHours(0, 0, 0, 0);
        return txDate < startDate;
      })
      .reduce((sum, tx) => {
        return sum + (tx.isDebit ? tx.amount : -tx.amount);
      }, 0);
  }

  // Running balance through filtered transactions
  let currentRunning = openingBalance;
  const printTransactions = [...filteredTransactions]
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
    .map((tx) => {
      if (tx.isDebit) {
        currentRunning += tx.amount;
      } else {
        currentRunning -= tx.amount;
      }
      return {
        ...tx,
        runningBalance: currentRunning,
      };
    })
    .reverse(); // Newest first for display

  const closingBalance = currentRunning;
  const outstandingAmount = closingBalance;

  // Format date range details for printing
  let formattedRange = 'All Transactions';
  if (dateFilter === 'today') {
    formattedRange = 'Today (22 Jun 2026)';
  } else if (dateFilter === '7days') {
    formattedRange = 'Last 7 Days (15 Jun 2026 to 22 Jun 2026)';
  } else if (dateFilter === 'month') {
    formattedRange = 'June 2026';
  } else if (dateFilter === 'custom') {
    if (customStartDate && customEndDate) {
      const formatDate = (dStr: string) => {
        try {
          const d = new Date(dStr);
          return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
        } catch {
          return dStr;
        }
      };
      formattedRange = `${formatDate(customStartDate)} to ${formatDate(customEndDate)}`;
    } else {
      formattedRange = 'Custom Period';
    }
  }

  // Automatically trigger printer/PDF save flow upon mount
  useEffect(() => {
    const timer = setTimeout(() => {
      window.print();
    }, 450);
    return () => clearTimeout(timer);
  }, []);

  // Print function
  const handlePrint = () => {
    window.print();
  };

  // Export to high-fidelity PDF format directly on the client side
  const handleDownload = async () => {
    const element = document.getElementById('printable-statement-content');
    if (!element) return;

    setIsGeneratingPdf(true);

    // Intercept computed styles to replace any unsupported oklch/oklab outputs
    const originalGetComputedStyle = window.getComputedStyle;
    window.getComputedStyle = function(el, pseudoElt) {
      const style = originalGetComputedStyle(el, pseudoElt);
      return new Proxy(style, {
        get(target, prop) {
          const val = Reflect.get(target, prop);
          if (typeof val === 'function') {
            return function(...args: any[]) {
              const res = val.apply(target, args);
              if (typeof res === 'string') {
                return replaceOklab(replaceOklch(res));
              }
              return res;
            };
          }
          if (typeof val === 'string') {
            return replaceOklab(replaceOklch(val));
          }
          return val;
        }
      });
    };

    try {
      // Use html2canvas to convert the HTML markup to canvas
      const canvas = await html2canvas(element, {
        scale: 3, // Premium high-fidelity resolution
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
        onclone: (clonedDoc) => {
          const clonedWin = clonedDoc.defaultView;
          if (clonedWin) {
            const originalClonedGetComputedStyle = clonedWin.getComputedStyle;
            clonedWin.getComputedStyle = function(el, pseudoElt) {
              const style = originalClonedGetComputedStyle(el, pseudoElt);
              return new Proxy(style, {
                get(target, prop) {
                  const val = Reflect.get(target, prop);
                  if (typeof val === 'function') {
                    return function(...args: any[]) {
                      const res = val.apply(target, args);
                      if (typeof res === 'string') {
                        return replaceOklab(replaceOklch(res));
                      }
                      return res;
                    };
                  }
                  if (typeof val === 'string') {
                    return replaceOklab(replaceOklch(val));
                  }
                  return val;
                }
              });
            };
          }

          // Extract and compile all active stylesheets safely from the main document
          let cssText = '';
          const sheets = document.styleSheets;
          for (let i = 0; i < sheets.length; i++) {
            const sheet = sheets[i];
            try {
              const rules = sheet.cssRules || sheet.rules;
              if (rules) {
                for (let j = 0; j < rules.length; j++) {
                  cssText += rules[j].cssText + '\n';
                }
              }
            } catch (e) {
              // Ignore cross-origin stylesheet errors gracefully
            }
          }

          // Fallback if cssText is empty
          if (!cssText) {
            const originalStyles = document.querySelectorAll('style');
            originalStyles.forEach((s) => {
              cssText += s.innerHTML + '\n';
            });
          }

          // Replace oklch and oklab with safe sRGB equivalents
          let safeCss = replaceOklch(cssText);
          safeCss = replaceOklab(safeCss);

          // Remove all style tags and stylesheet links from the cloned doc to avoid html2canvas crash
          const styleEls = clonedDoc.querySelectorAll('style, link[rel="stylesheet"]');
          styleEls.forEach((el) => {
            if (el.parentNode) {
              el.parentNode.removeChild(el);
            }
          });

          // Append our consolidated and parsed safe style tag
          const head = clonedDoc.head || clonedDoc.getElementsByTagName('head')[0];
          if (head) {
            const safeStyleTag = clonedDoc.createElement('style');
            safeStyleTag.type = 'text/css';
            safeStyleTag.appendChild(clonedDoc.createTextNode(safeCss));
            head.appendChild(safeStyleTag);
          }

          const clonedElement = clonedDoc.getElementById('printable-statement-content');
          if (clonedElement) {
            // Apply lightweight, pristine themes in the cloned sandbox for professional look
            clonedElement.classList.remove('dark');
            clonedElement.style.backgroundColor = '#ffffff';
            clonedElement.style.color = '#000000';
            clonedElement.style.padding = '24px';
            clonedElement.style.borderRadius = '0px';

            // Convert and force text color readability to absolute black/slate
            const textNodes = clonedElement.querySelectorAll('*');
            textNodes.forEach((node: any) => {
              if (node.classList.contains('text-white') || node.classList.contains('dark:text-white')) {
                node.style.color = '#000000';
              }
              if (node.classList.contains('text-slate-100') || node.classList.contains('dark:text-slate-100')) {
                node.style.color = '#0f172a';
              }
              if (node.classList.contains('text-slate-150') || node.classList.contains('dark:text-slate-150')) {
                node.style.color = '#0f172a';
              }
              if (node.classList.contains('text-slate-200') || node.classList.contains('dark:text-slate-200')) {
                node.style.color = '#334155';
              }
              if (node.classList.contains('text-slate-300') || node.classList.contains('dark:text-slate-300')) {
                node.style.color = '#475569';
              }
              if (node.classList.contains('text-slate-400') || node.classList.contains('dark:text-slate-400')) {
                node.style.color = '#64748b';
              }
              if (node.classList.contains('bg-slate-900') || node.classList.contains('dark:bg-slate-900')) {
                node.style.backgroundColor = '#f8fafc';
                node.style.color = '#0f172a';
              }
              if (node.classList.contains('border-slate-800') || node.classList.contains('dark:border-slate-800')) {
                node.style.borderColor = '#cbd5e1';
              }
              if (node.classList.contains('divide-slate-800/60') || node.classList.contains('dark:divide-slate-800/60')) {
                node.style.borderColor = '#e2e8f0';
              }
            });

            // Adjust Outstanding status badge style
            const badges = clonedElement.querySelectorAll('.rounded-full');
            badges.forEach((node: any) => {
              if (node.textContent?.includes('Pending')) {
                node.style.backgroundColor = '#fee2e2'; // light red
                node.style.color = '#991b1b'; // dark red
              } else if (node.textContent?.includes('Clear')) {
                node.style.backgroundColor = '#d1fae5'; // light green
                node.style.color = '#065f46'; // dark green
              }
            });
          }
        },
      });

      const imgData = canvas.toDataURL('image/png');
      const pdf = new jsPDF('p', 'mm', 'a4');
      
      const imgWidth = 210; // A4 width in mm
      const pageHeight = 297; // A4 height in mm
      const imgHeight = (canvas.height * imgWidth) / canvas.width;
      
      let heightLeft = imgHeight;
      let position = 0;

      // Add cover/first page
      pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
      heightLeft -= pageHeight;

      // Append extra pages as required
      while (heightLeft > 0) {
        position = heightLeft - imgHeight;
        pdf.addPage();
        pdf.addImage(imgData, 'PNG', 0, position, imgWidth, imgHeight, undefined, 'FAST');
        heightLeft -= pageHeight;
      }

      pdf.save(`Mahabir_Quantum_India_${customer.name.replace(/\s+/g, '_')}_Statement.pdf`);
    } catch (error) {
      console.error('Failed to generate statement PDF:', error);
    } finally {
      // Restore original getComputedStyle
      window.getComputedStyle = originalGetComputedStyle;
      setIsGeneratingPdf(false);
    }
  };

  // Share via WhatsApp
  const handleShareWhatsApp = () => {
    let txSummary = printTransactions
      .slice(0, 5)
      .map(
        (tx) =>
          `• ${tx.date}: ${tx.isDebit ? 'Sale' : 'Received'} ₹${tx.amount.toLocaleString('en-IN')} (${tx.notes || 'No notes'})`
      )
      .join('\n');

    if (printTransactions.length > 5) {
      txSummary += `\n• ...and ${printTransactions.length - 5} more transactions`;
    }

    const textMessage = 
`*Mahabir Quantum India - Statement of Account*
-------------------------------
*Customer:* ${customer.name}
*Mobile:* ${customer.mobile}
-------------------------------
*Opening Balance:* ₹${openingBalance.toLocaleString('en-IN')}
*Closing/Outstanding:* ₹${outstandingAmount.toLocaleString('en-IN')}

*Recent Transactions:*
${txSummary || 'No recent transactions in this period.'}

Generated via BIMAN Ledger App.`;

    const encodedText = encodeURIComponent(textMessage);
    const whatsappUrl = `https://api.whatsapp.com/send?phone=${customer.mobile !== 'N/A' ? '91' + customer.mobile : ''}&text=${encodedText}`;
    window.open(whatsappUrl, '_blank');
  };

  return (
    <div id="statement-preview" className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs overflow-y-auto print:absolute print:inset-0 print:p-0 print:bg-white print:backdrop-none no-print-backdrop">
      {/* Printable Sheet Container */}
      <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800 flex flex-col max-h-[90vh] overflow-hidden print:shadow-none print:border-none print:max-h-none print:bg-white print:text-black">
        {/* Modal Controls Bar */}
        <div className="flex items-center justify-between p-4 border-b border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 print:hidden no-print">
          <div className="flex items-center gap-2">
            <FileText className="w-5 h-5 text-blue-600" />
            <span className="font-display font-semibold text-slate-800 dark:text-slate-100">
              Professional Ledger Statement
            </span>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-500 dark:text-slate-400 transition-colors"
            id="close-statement-btn"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Outer content container for scrolling within modal */}
        <div className="flex-1 overflow-y-auto p-8 print:p-0 printable-statement-area">
          {/* Printable Layout starts here */}
          <div id="printable-statement-content" className="space-y-6">
            {/* Header branding */}
            <div className="flex justify-between items-start border-b pb-6 border-slate-200 dark:border-slate-800 print:border-slate-300">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 bg-blue-600 rounded-xl flex items-center justify-center text-white print:[print-color-adjust:exact]">
                  <Plane className="w-5.5 h-5.5 leading-none rotate-45 transform" />
                </div>
                <div>
                  <div className="flex flex-col">
                    <span className="font-display text-lg font-bold tracking-tight text-blue-600 dark:text-blue-400 print:text-blue-600 leading-tight">
                      Mahabir Quantum India
                    </span>
                    <div className="flex items-center gap-1.5 mt-0.5">
                      <span className="font-display text-xs font-semibold text-slate-600 dark:text-slate-300 print:text-slate-800">
                        BIMAN Ledger System
                      </span>
                      <span className="text-[9px] bg-blue-50 dark:bg-blue-950 text-blue-700 dark:text-blue-350 px-1.5 py-0.5 rounded-full font-semibold print:border print:border-blue-200 uppercase tracking-widest">
                        Official
                      </span>
                    </div>
                  </div>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-1">
                    Speedy Receivable & Account Ledger Tracking
                  </p>
                </div>
              </div>

              <div className="text-right">
                <span className="font-display font-semibold text-xs tracking-widest text-slate-450 dark:text-slate-450 uppercase block">
                  Statement of Account
                </span>
                <span className="text-xs font-mono text-slate-700 dark:text-slate-300 mt-1 block">
                  Period: <span className="font-semibold text-slate-900 dark:text-white print:text-black">{formattedRange}</span>
                </span>
                <span className="text-[10px] font-mono text-slate-400 mt-0.5 block">
                  As of: {new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}
                </span>
              </div>
            </div>

            {/* Customer & Company Meta section */}
            <div className="grid grid-cols-2 gap-4 text-xs text-slate-600 dark:text-slate-300 print:text-slate-800">
              <div>
                <span className="font-semibold text-slate-400 dark:text-slate-500 block mb-1 uppercase tracking-wider">
                  Prepared For:
                </span>
                <p className="text-base font-bold text-slate-800 dark:text-slate-150 print:text-black">
                  {customer.name}
                </p>
                {customer.mobile !== 'N/A' && (
                  <p className="mt-1 font-mono">Mobile: +91 {customer.mobile}</p>
                )}
              </div>

              <div className="text-right">
                <span className="font-semibold text-slate-400 dark:text-slate-500 block mb-1 uppercase tracking-wider">
                  Summary Matrix:
                </span>
                <div className="inline-grid grid-cols-2 gap-x-4 gap-y-1 font-mono text-right mt-1">
                  <span>Opening Bal:</span>
                  <span className="font-semibold">₹{openingBalance.toLocaleString('en-IN')}</span>
                  <span>Closing Bal:</span>
                  <span className="font-semibold text-blue-600 dark:text-blue-400 print:text-blue-700">
                    ₹{outstandingAmount.toLocaleString('en-IN')}
                  </span>
                </div>
              </div>
            </div>

            {/* Balance Highlight board */}
            <div className="bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 p-4 rounded-xl flex items-center justify-between print:border-slate-200 print:bg-slate-50 print:text-black">
              <div>
                <span className="text-xs text-slate-500 uppercase font-medium">Outstanding Balance Payable</span>
                <h1 className="text-2xl font-bold font-mono text-slate-950 dark:text-white print:text-black mt-0.5">
                  ₹{outstandingAmount.toLocaleString('en-IN')}
                </h1>
              </div>
              <div className="text-right">
                <span className="text-xs text-slate-500 block uppercase font-medium">Status</span>
                <span
                  className={`inline-block px-2.5 py-1 rounded-full text-xs font-semibold mt-1 uppercase tracking-wider ${
                    outstandingAmount > 0
                      ? 'bg-rose-50 text-rose-700 border border-rose-100 dark:bg-rose-950/35 dark:text-rose-350 dark:border-0'
                      : outstandingAmount === 0
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-100 dark:bg-emerald-950/35 dark:text-emerald-350 dark:border-0'
                      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                  }`}
                >
                  {outstandingAmount > 0 ? 'Pending' : outstandingAmount === 0 ? 'Clear / Zero' : 'Advance'}
                </span>
              </div>
            </div>

            {/* Transactions Statement Table */}
            <div>
              <span className="font-display font-semibold text-xs text-slate-500 dark:text-slate-400 uppercase block mb-2 tracking-wider">
                Transaction Timeline Breakdown
              </span>
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-400 uppercase tracking-widest font-semibold print:border-slate-300 print:text-slate-700 bg-slate-50/50 dark:bg-slate-900/30">
                    <th className="py-2.5 px-2">Date</th>
                    <th className="py-2.5 px-2">Description</th>
                    <th className="py-2.5 px-2 text-right">Debit (+)</th>
                    <th className="py-2.5 px-2 text-right">Credit (-)</th>
                    <th className="py-2.5 px-2 text-right">Run Bal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60 print:divide-slate-200">
                  {printTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-400 dark:text-slate-500 font-medium">
                        No transactions found for the filtered period.
                      </td>
                    </tr>
                  ) : (
                    printTransactions.map((tx) => (
                      <tr key={tx.id} className="hover:bg-slate-50/40 dark:hover:bg-slate-900/10 print:hover:bg-transparent">
                        <td className="py-3 px-2 font-mono whitespace-nowrap text-slate-500 dark:text-slate-400 print:text-slate-800">
                          {tx.date}
                        </td>
                        <td className="py-3 px-2 text-slate-800 dark:text-slate-200 print:text-black">
                          <p className="font-medium">{tx.transactionType}</p>
                          {tx.notes && (
                            <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 max-w-[240px] italic">
                              {tx.notes}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-rose-600 dark:text-rose-400 print:text-rose-700">
                          {tx.isDebit ? `₹${tx.amount.toLocaleString('en-IN')}` : '-'}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-emerald-600 dark:text-emerald-400 print:text-emerald-700">
                          {tx.isCredit ? `₹${tx.amount.toLocaleString('en-IN')}` : '-'}
                        </td>
                        <td className="py-3 px-2 text-right font-mono font-medium text-slate-800 dark:text-slate-100 print:text-black">
                          ₹{tx.runningBalance.toLocaleString('en-IN')}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {/* Print Footer notice */}
            <div className="hidden print:block text-[10px] text-slate-400 border-t pt-4 text-center mt-12">
              This statement is prepared by Mahabir Quantum India using BIMAN Ledger. This is a computer-generated output and does not require a physical signature.
            </div>
          </div>
        </div>

        {/* Bottom Options Drawer */}
        <div className="p-4 bg-slate-50 dark:bg-slate-900 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-2 print:hidden no-print">
          <button
            onClick={handleDownload}
            disabled={isGeneratingPdf}
            className={`flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl border font-medium text-xs transition-colors cursor-pointer ${
              isGeneratingPdf
                ? 'bg-slate-100 border-slate-200 text-slate-400 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-500 cursor-not-allowed'
                : 'bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
            }`}
            id="download-statement-btn"
          >
            {isGeneratingPdf ? (
              <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
            ) : (
              <Download className="w-4 h-4 text-blue-600" />
            )}
            <span>{isGeneratingPdf ? 'Generating PDF...' : 'Download PDF'}</span>
          </button>

          <button
            onClick={handleShareWhatsApp}
            className="flex items-center justify-center gap-1.5 py-2.5 px-3 bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-700 dark:text-slate-200 font-medium text-xs transition-colors cursor-pointer"
            id="share-whatsapp-btn"
          >
            <Share2 className="w-4 h-4 text-emerald-600" />
            <span>Share WA</span>
          </button>
        </div>
      </div>
    </div>
  );
}
