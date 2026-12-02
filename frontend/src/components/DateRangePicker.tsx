import { useEffect, useState } from 'react';
import { todayBogota } from '@/utils/dates';
import {
  WEEKDAY_LABELS,
  addMonths,
  formatDisplayDate,
  monthGrid,
  monthKey,
  monthTitle,
  parseDisplayDate,
} from '@/utils/calendar';
import { PERIOD_PRESETS, activePreset, presetRange, type PeriodPresetId } from '@/utils/periods';

export interface DateRange {
  from: string;
  to: string;
}

interface DateRangePickerProps {
  from: string;
  to: string;
  onChange: (range: DateRange) => void;
}

type Step = 'from' | 'to';

/** El mes de la izquierda es el anterior al final del rango, para ver el rango completo a la derecha. */
function viewFor(from: string, to: string): string {
  return addMonths(monthKey(to || from || todayBogota()), -1);
}

function CalendarIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
      <path d="M3.5 10h17M8 3v4M16 3v4" />
    </svg>
  );
}

function Chevron({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round">
      <path d={direction === 'left' ? 'M15 5 8 12l7 7' : 'M9 5l7 7-7 7'} />
    </svg>
  );
}

export function DateRangePicker({ from, to, onChange }: DateRangePickerProps) {
  const [open, setOpen] = useState(false);
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);
  const [step, setStep] = useState<Step>('from');
  const [view, setView] = useState(() => viewFor(from, to));
  const [hover, setHover] = useState('');
  const [typing, setTyping] = useState<{ field: Step; text: string } | null>(null);
  const today = todayBogota();

  useEffect(() => {
    if (!open) return undefined;
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  function openPicker() {
    setDraftFrom(from);
    setDraftTo(to);
    setStep('from');
    setView(viewFor(from, to));
    setHover('');
    setTyping(null);
    setOpen(true);
  }

  function applyPreset(id: PeriodPresetId) {
    onChange(presetRange(id));
    setOpen(false);
  }

  function startCustom() {
    setDraftFrom('');
    setDraftTo('');
    setStep('from');
    setHover('');
  }

  function pickDay(date: string) {
    if (step === 'from') {
      setDraftFrom(date);
      setDraftTo('');
      setStep('to');
      return;
    }
    if (date < draftFrom) {
      setDraftTo(draftFrom);
      setDraftFrom(date);
    } else {
      setDraftTo(date);
    }
    setStep('from');
    setHover('');
  }

  function typeDate(field: Step, text: string) {
    setTyping({ field, text });
    const parsed = parseDisplayDate(text);
    if (!parsed) return;
    if (field === 'from') {
      setDraftFrom(parsed);
      if (draftTo && parsed > draftTo) setDraftTo(parsed);
    } else {
      setDraftTo(parsed);
      if (draftFrom && parsed < draftFrom) setDraftFrom(parsed);
    }
    setView(addMonths(monthKey(parsed), field === 'from' ? 0 : -1));
  }

  function apply() {
    if (!draftFrom) return;
    onChange({ from: draftFrom, to: draftTo || draftFrom });
    setOpen(false);
  }

  const appliedPreset = activePreset(from, to, today);
  const presetLabel = PERIOD_PRESETS.find((preset) => preset.id === appliedPreset)?.label;
  const rangeText = from || to ? `${formatDisplayDate(from) || '…'} – ${formatDisplayDate(to) || '…'}` : '';
  const draftPreset = activePreset(draftFrom, draftTo, today);

  const previewEnd = step === 'to' && hover && hover >= draftFrom ? hover : draftTo;
  const months = [view, addMonths(view, 1)];

  return (
    <div className="range-picker">
      <button
        type="button"
        className="range-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openPicker())}
      >
        <CalendarIcon />
        <span className="range-trigger-label">
          {appliedPreset === 'all' ? <b>Todo el período</b> : (
            <>
              <b>{presetLabel ?? 'Personalizado'}</b>
              <span>{rangeText}</span>
            </>
          )}
        </span>
      </button>

      {open ? (
        <>
          <div className="range-backdrop" onClick={() => setOpen(false)} role="presentation" />
          <div className="range-popover" role="dialog" aria-label="Elegir período">
            <div className="range-presets">
              {PERIOD_PRESETS.map((preset) => (
                <button
                  type="button"
                  key={preset.id}
                  className={`range-preset${draftPreset === preset.id ? ' active' : ''}`}
                  onClick={() => applyPreset(preset.id)}
                >
                  {preset.label}
                </button>
              ))}
              <button
                type="button"
                className={`range-preset${draftPreset === '' ? ' active' : ''}`}
                onClick={startCustom}
              >
                Personalizar
              </button>
            </div>

            <div className="range-body">
              <div className="range-fields">
                {(['from', 'to'] as const).map((field) => {
                  const value = field === 'from' ? draftFrom : draftTo;
                  return (
                    <label key={field} className={`range-field${step === field ? ' is-active' : ''}`}>
                      <span>{field === 'from' ? 'Desde' : 'Hasta'}</span>
                      <input
                        inputMode="numeric"
                        placeholder="dd/mm/aaaa"
                        maxLength={10}
                        value={typing?.field === field ? typing.text : formatDisplayDate(value)}
                        onFocus={() => setStep(field)}
                        onChange={(event) => typeDate(field, event.target.value)}
                        onBlur={() => setTyping(null)}
                      />
                    </label>
                  );
                })}
              </div>

              <div className="cal-months">
                {months.map((key, index) => (
                  <div className="cal-month" key={key}>
                    <div className="cal-head">
                      {index === 0 ? (
                        <button type="button" className="cal-nav-btn" aria-label="Mes anterior" onClick={() => setView((current) => addMonths(current, -1))}>
                          <Chevron direction="left" />
                        </button>
                      ) : <span />}
                      <p className="cal-title">{monthTitle(key)}</p>
                      <button
                        type="button"
                        className={`cal-nav-btn${index === 0 ? ' only-mobile' : ''}`}
                        aria-label="Mes siguiente"
                        onClick={() => setView((current) => addMonths(current, 1))}
                      >
                        <Chevron direction="right" />
                      </button>
                    </div>
                    <div className="cal-grid" onMouseLeave={() => setHover('')}>
                      {WEEKDAY_LABELS.map((label) => <span className="cal-weekday" key={label}>{label}</span>)}
                      {monthGrid(key).map((cell) => {
                        if (!cell.inMonth) return <span className="cal-day is-out" key={cell.date} />;
                        const isStart = cell.date === draftFrom;
                        const isEnd = Boolean(previewEnd) && cell.date === previewEnd;
                        const inside = Boolean(draftFrom && previewEnd) && cell.date > draftFrom && cell.date < previewEnd;
                        const classes = [
                          'cal-day',
                          isStart ? 'is-start' : '',
                          isEnd ? 'is-end' : '',
                          inside ? 'is-inside' : '',
                          cell.date === today ? 'is-today' : '',
                        ].filter(Boolean).join(' ');
                        return (
                          <button
                            type="button"
                            key={cell.date}
                            className={classes}
                            aria-pressed={isStart || isEnd}
                            aria-label={formatDisplayDate(cell.date)}
                            onClick={() => pickDay(cell.date)}
                            onMouseEnter={() => setHover(cell.date)}
                          >
                            {Number(cell.date.slice(8, 10))}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="range-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancelar</button>
              <button type="button" className="btn btn-primary" onClick={apply} disabled={!draftFrom}>Aplicar</button>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
