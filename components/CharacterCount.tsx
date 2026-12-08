import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ACCEPTED_FILE_TYPES, ACCEPTED_HINT, readDocumentFile, yieldToPaint } from '../utils/fileText';
import {
  CountBasis,
  DEFAULT_PAGE_SIZE,
  TextCount,
  addCounts,
  charsFor,
  countText,
  parseAmount,
  standardPages,
} from '../utils/charCount';

// Character count for quoting a translation. Separate from the comparison: paste
// text or drop documents, and see characters, standard pages and the price. Files
// are read in the browser like everywhere else in the app; nothing is uploaded, and
// the texts are not kept once the page is closed — only the rate is remembered.

interface CharacterCountProps {
  settings: {
    font: 'sans' | 'serif' | 'mono';
    theme: 'light' | 'dark' | 'slate';
    fontSize: number;
  };
  onExit: () => void;
}

interface CountedFile {
  id: string;
  name: string;
  count?: TextCount;
  error?: string;
}

interface QuoteSettings {
  basis: CountBasis;
  /** As typed, so "350," survives while the user is still typing. */
  pageSize: string;
  rate: string;
}

const QUOTE_KEY = 'redline-quote';

const loadQuoteSettings = (): QuoteSettings => {
  const fallback: QuoteSettings = { basis: 'withSpaces', pageSize: String(DEFAULT_PAGE_SIZE), rate: '' };
  try {
    const saved = JSON.parse(localStorage.getItem(QUOTE_KEY) ?? 'null');
    if (saved && typeof saved === 'object') {
      return {
        basis: saved.basis === 'withoutSpaces' ? 'withoutSpaces' : 'withSpaces',
        pageSize: typeof saved.pageSize === 'string' ? saved.pageSize : fallback.pageSize,
        rate: typeof saved.rate === 'string' ? saved.rate : '',
      };
    }
  } catch {
    // A broken entry just means the defaults.
  }
  return fallback;
};

const integer = new Intl.NumberFormat('cs-CZ');
const pages = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = new Intl.NumberFormat('cs-CZ', { style: 'currency', currency: 'CZK' });

const PASTED_NAME = 'Vložený text';

const CharacterCount: React.FC<CharacterCountProps> = ({ settings, onExit }) => {
  const isDark = settings.theme === 'dark';
  const [pasted, setPasted] = useState('');
  const [files, setFiles] = useState<CountedFile[]>([]);
  const [importing, setImporting] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [copied, setCopied] = useState(false);
  const [quote, setQuote] = useState<QuoteSettings>(loadQuoteSettings);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const busy = useRef(false);

  useEffect(() => {
    localStorage.setItem(QUOTE_KEY, JSON.stringify(quote));
  }, [quote]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onExit();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onExit]);

  const pastedCount = useMemo(() => countText(pasted), [pasted]);

  const addFiles = async (list: FileList | File[] | null | undefined) => {
    const picked = Array.from(list ?? []);
    // One batch at a time: a second drop mid-parse would interleave with the first.
    if (!picked.length || busy.current) return;
    busy.current = true;
    try {
      for (const file of picked) {
        setImporting(file.name);
        await yieldToPaint();
        const id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        try {
          const { text } = await readDocumentFile(file);
          setFiles(previous => [...previous, { id, name: file.name, count: countText(text) }]);
        } catch (error) {
          const message = error instanceof Error ? error.message : 'Soubor se nepodařilo přečíst.';
          setFiles(previous => [...previous, { id, name: file.name, error: message }]);
        }
      }
    } finally {
      setImporting(null);
      busy.current = false;
    }
  };

  const pageSize = parseAmount(quote.pageSize) || DEFAULT_PAGE_SIZE;
  const rate = parseAmount(quote.rate);

  const rows = [
    ...(pasted.trim() ? [{ id: 'pasted', name: PASTED_NAME, count: pastedCount }] : []),
    ...files,
  ];
  const counted = rows.filter((row): row is { id: string; name: string; count: TextCount } => Boolean(row.count));
  const total = addCounts(counted.map(row => row.count));
  const totalPages = standardPages(charsFor(total, quote.basis), pageSize);
  const priceOf = (count: TextCount) =>
    rate === null ? null : standardPages(charsFor(count, quote.basis), pageSize) * rate;

  const basisLabel = quote.basis === 'withSpaces' ? 'včetně mezer' : 'bez mezer';

  const handleCopy = async () => {
    const lines = counted.map(row => {
      const chars = charsFor(row.count, quote.basis);
      const price = priceOf(row.count);
      return `${row.name}: ${integer.format(chars)} znaků, ${pages.format(standardPages(chars, pageSize))} NS${
        price === null ? '' : `, ${money.format(price)}`
      }`;
    });
    const totalPrice = priceOf(total);
    lines.push(
      `Celkem: ${integer.format(charsFor(total, quote.basis))} znaků ${basisLabel}, ${pages.format(totalPages)} NS (1 NS = ${integer.format(pageSize)} znaků)${
        totalPrice === null ? '' : `, ${money.format(totalPrice)} (${money.format(rate!)} / NS)`
      }`
    );
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      alert('Kopírování se nepodařilo.');
    }
  };

  const panel = `rounded-lg shadow-sm border overflow-hidden flex flex-col ${
    isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
  }`;
  const panelHeader = `px-3 h-[38px] shrink-0 flex items-center justify-between border-b ${
    isDark ? 'bg-slate-800 border-slate-700' : 'bg-white border-slate-200'
  }`;
  const chipClass = (active: boolean) =>
    `text-[10px] px-2 py-1 rounded border transition-colors ${
      active
        ? isDark
          ? 'bg-slate-700 text-slate-100 border-slate-600 font-medium'
          : 'bg-white text-slate-800 border-slate-300 font-medium shadow-sm'
        : isDark
          ? 'text-slate-500 border-transparent hover:text-slate-300'
          : 'text-slate-500 border-transparent hover:text-slate-800'
    }`;
  const inputClass = `w-16 text-right text-[11px] font-mono px-1.5 py-0.5 rounded border focus:outline-none focus:ring-2 focus:ring-blue-500/30 ${
    isDark ? 'bg-slate-950 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
  }`;
  const iconButton = `p-1 rounded ${isDark ? 'hover:bg-slate-700 text-slate-400' : 'hover:bg-slate-100 text-slate-500'}`;
  const cell = 'px-2 sm:px-3 py-2 text-right tabular-nums whitespace-nowrap';
  const muted = isDark ? 'text-slate-500' : 'text-slate-400';

  return (
    <div
      className={`flex flex-col h-full overflow-hidden ${isDark ? 'bg-slate-950' : 'bg-slate-200'}`}
      onDragOver={event => {
        event.preventDefault();
        setIsDragging(true);
      }}
      onDragLeave={event => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setIsDragging(false);
      }}
      onDrop={event => {
        event.preventDefault();
        setIsDragging(false);
        void addFiles(event.dataTransfer.files);
      }}
    >
      {/* Toolbar */}
      <div
        className={`shrink-0 flex flex-wrap items-center gap-x-4 gap-y-1 px-3 min-h-[42px] py-1 border-b ${
          isDark ? 'bg-slate-900 border-slate-800' : 'bg-white border-slate-200'
        }`}
      >
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Počet znaků</span>
        <span className={`hidden md:inline text-[10px] ${muted}`}>Vše se počítá v prohlížeči, nic se nenahrává</span>
        <button onClick={onExit} className={`${iconButton} ml-auto sm:hidden`} title="Zpět na porovnání (Esc)">
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
        </button>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 sm:ml-auto whitespace-nowrap">
          <div className={`flex gap-1 rounded-md p-0.5 ${isDark ? 'bg-slate-800' : 'bg-slate-200/60'}`} role="group" aria-label="Počítat znaky">
            <button
              onClick={() => setQuote(q => ({ ...q, basis: 'withSpaces' }))}
              aria-pressed={quote.basis === 'withSpaces'}
              className={chipClass(quote.basis === 'withSpaces')}
            >
              S mezerami
            </button>
            <button
              onClick={() => setQuote(q => ({ ...q, basis: 'withoutSpaces' }))}
              aria-pressed={quote.basis === 'withoutSpaces'}
              className={chipClass(quote.basis === 'withoutSpaces')}
            >
              Bez mezer
            </button>
          </div>

          <label className="flex items-center gap-1.5 text-[10px] text-slate-500">
            1 NS =
            <input
              className={inputClass}
              inputMode="numeric"
              value={quote.pageSize}
              onChange={event => setQuote(q => ({ ...q, pageSize: event.target.value }))}
              onBlur={() => setQuote(q => ({ ...q, pageSize: String(parseAmount(q.pageSize) || DEFAULT_PAGE_SIZE) }))}
              aria-label="Znaků na normostranu"
            />
            znaků
          </label>

          <label className="flex items-center gap-1.5 text-[10px] text-slate-500">
            Cena za NS
            <input
              className={inputClass}
              inputMode="decimal"
              placeholder="0"
              value={quote.rate}
              onChange={event => setQuote(q => ({ ...q, rate: event.target.value }))}
              aria-label="Cena za normostranu v Kč"
            />
            Kč
          </label>

          <button onClick={onExit} className={`${iconButton} hidden sm:block`} title="Zpět na porovnání (Esc)">
            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
          </button>
        </div>
      </div>

      <main className="flex-1 grid grid-cols-1 lg:grid-cols-2 gap-2 p-2 overflow-hidden">
        {/* Pasted text */}
        <section className={panel}>
          <div className={panelHeader}>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Text</span>
            {pasted && (
              <button onClick={() => setPasted('')} className={`text-[10px] ${muted} hover:text-red-500`}>
                Vymazat
              </button>
            )}
          </div>
          <textarea
            className={`flex-1 w-full p-4 resize-none focus:outline-none leading-relaxed ${
              isDark ? 'bg-slate-950 text-slate-200' : 'bg-white text-slate-700'
            }`}
            style={{ fontSize: `${settings.fontSize}px` }}
            value={pasted}
            onChange={event => setPasted(event.target.value)}
            placeholder={`Vložte text, nebo sem přetáhněte soubory — ${ACCEPTED_HINT}…`}
            spellCheck={false}
          />
          <div className={`px-3 h-[24px] shrink-0 border-t text-[9px] flex justify-between items-center ${
            isDark ? 'border-slate-800 text-slate-500' : 'border-slate-100 text-slate-400'
          }`}>
            <span>{integer.format(pastedCount.words)} slov</span>
            <span>
              {integer.format(pastedCount.chars)} znaků s mezerami · {integer.format(pastedCount.charsNoSpaces)} bez mezer
            </span>
          </div>
        </section>

        {/* The count */}
        <section className={panel}>
          <div className={panelHeader}>
            <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Dokumenty</span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => fileInputRef.current?.click()}
                className={`text-[10px] px-2 py-1 rounded border font-medium ${
                  isDark ? 'border-slate-700 text-slate-300 hover:bg-slate-700' : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                }`}
              >
                Přidat soubory
              </button>
              {files.length > 0 && (
                <button onClick={() => setFiles([])} className={`text-[10px] ${muted} hover:text-red-500`}>
                  Odebrat vše
                </button>
              )}
            </div>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept={ACCEPTED_FILE_TYPES}
              className="hidden"
              onChange={event => {
                void addFiles(event.target.files);
                event.target.value = '';
              }}
            />
          </div>

          <div className="flex-1 overflow-auto">
            {rows.length === 0 ? (
              <button
                onClick={() => fileInputRef.current?.click()}
                className={`m-4 w-[calc(100%-2rem)] h-40 rounded-lg border-2 border-dashed flex flex-col items-center justify-center gap-1 text-xs ${
                  isDark ? 'border-slate-700 text-slate-500 hover:border-slate-500' : 'border-slate-200 text-slate-400 hover:border-slate-300'
                }`}
              >
                <span className="font-medium">Přetáhněte sem dokumenty, nebo klikněte</span>
                <span className="text-[10px] opacity-80">{ACCEPTED_HINT} · i víc najednou</span>
              </button>
            ) : (
              <table className={`w-full text-xs ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                <thead className={`text-[9px] uppercase tracking-wider ${muted}`}>
                  <tr className={`border-b ${isDark ? 'border-slate-800' : 'border-slate-100'}`}>
                    <th className="px-3 py-2 text-left font-bold">Dokument</th>
                    <th className={`${cell} font-bold ${quote.basis === 'withSpaces' ? 'text-slate-500' : ''}`}>S mezerami</th>
                    <th className={`${cell} font-bold ${quote.basis === 'withoutSpaces' ? 'text-slate-500' : ''}`}>Bez mezer</th>
                    <th className={`${cell} font-bold hidden sm:table-cell`}>Slova</th>
                    <th className={`${cell} font-bold`}>NS</th>
                    {rate !== null && <th className={`${cell} font-bold`}>Cena</th>}
                    <th className="w-8" />
                  </tr>
                </thead>
                <tbody>
                  {rows.map(row => (
                    <tr key={row.id} className={`border-b ${isDark ? 'border-slate-800/60' : 'border-slate-50'}`}>
                      <td className="px-3 py-2 max-w-[9rem] sm:max-w-[14rem]">
                        <div className={`truncate ${row.id === 'pasted' ? 'italic' : ''}`} title={row.name}>{row.name}</div>
                        {'error' in row && row.error && (
                          <div className="text-[10px] text-red-500 whitespace-normal">{row.error}</div>
                        )}
                      </td>
                      {row.count ? (
                        <>
                          <td className={`${cell} ${quote.basis === 'withSpaces' ? 'font-semibold' : muted}`}>{integer.format(row.count.chars)}</td>
                          <td className={`${cell} ${quote.basis === 'withoutSpaces' ? 'font-semibold' : muted}`}>{integer.format(row.count.charsNoSpaces)}</td>
                          <td className={`${cell} ${muted} hidden sm:table-cell`}>{integer.format(row.count.words)}</td>
                          <td className={cell}>{pages.format(standardPages(charsFor(row.count, quote.basis), pageSize))}</td>
                          {rate !== null && <td className={cell}>{money.format(priceOf(row.count)!)}</td>}
                        </>
                      ) : (
                        <>
                          <td colSpan={rate !== null ? 5 : 4} className="hidden sm:table-cell" />
                          <td colSpan={rate !== null ? 4 : 3} className="sm:hidden" />
                        </>
                      )}
                      <td className="pr-2 text-right">
                        <button
                          onClick={() => (row.id === 'pasted' ? setPasted('') : setFiles(fs => fs.filter(f => f.id !== row.id)))}
                          className={`${iconButton} hover:text-red-500`}
                          title="Odebrat"
                        >
                          <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
                {counted.length > 1 && (
                  <tfoot>
                    <tr className="font-bold">
                      <td className="px-3 py-2">Celkem</td>
                      <td className={cell}>{integer.format(total.chars)}</td>
                      <td className={cell}>{integer.format(total.charsNoSpaces)}</td>
                      <td className={`${cell} hidden sm:table-cell`}>{integer.format(total.words)}</td>
                      <td className={cell}>{pages.format(totalPages)}</td>
                      {rate !== null && <td className={cell}>{money.format(priceOf(total)!)}</td>}
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            )}
          </div>

          {/* The figure the quote is about */}
          <div className={`shrink-0 border-t px-4 py-3 flex flex-wrap items-end justify-between gap-x-4 gap-y-2 ${
            isDark ? 'border-slate-800 bg-slate-900' : 'border-slate-100 bg-slate-50/60'
          }`}>
            <div>
              <div className={`text-[9px] font-bold uppercase tracking-wider ${muted}`}>
                Celkem · {basisLabel} · 1 NS = {integer.format(pageSize)} znaků
              </div>
              <div className="text-lg font-semibold tabular-nums">
                {integer.format(charsFor(total, quote.basis))} znaků · {pages.format(totalPages)} NS
              </div>
            </div>
            <div className="flex items-end gap-3">
              {rate !== null && (
                <div className="text-right">
                  <div className={`text-[9px] font-bold uppercase tracking-wider ${muted}`}>Cena · {money.format(rate)} / NS</div>
                  <div className="text-lg font-semibold tabular-nums">{money.format(priceOf(total)!)}</div>
                </div>
              )}
              <button
                onClick={handleCopy}
                disabled={counted.length === 0}
                className="text-[10px] px-2.5 py-1.5 rounded-md font-bold uppercase tracking-wide bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40"
                title="Zkopíruje souhrn pro nabídku"
              >
                {copied ? 'Zkopírováno' : 'Kopírovat'}
              </button>
            </div>
          </div>
        </section>
      </main>

      {isDragging && (
        <div className={`fixed inset-3 z-40 flex flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-blue-400 pointer-events-none ${
          isDark ? 'bg-slate-950/80 text-blue-300' : 'bg-blue-50/80 text-blue-600'
        }`}>
          <span className="text-xs font-bold uppercase tracking-wider">Pusťte soubory pro spočítání</span>
          <span className="text-[10px] opacity-70">{ACCEPTED_HINT} · zůstanou jen v prohlížeči</span>
        </div>
      )}

      {importing && (
        <div className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-50 flex items-center gap-2 px-3 py-2 rounded-md shadow-lg text-xs ${
          isDark ? 'bg-slate-800 text-slate-200' : 'bg-white text-slate-600'
        }`}>
          <svg className="w-4 h-4 animate-spin text-blue-500" fill="none" viewBox="0 0 24 24">
            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
            <path className="opacity-90" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
          </svg>
          Načítám {importing}…
        </div>
      )}
    </div>
  );
};

export default CharacterCount;
