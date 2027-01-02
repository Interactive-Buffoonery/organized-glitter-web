import { useId, useState } from 'react';
import { DateField } from '@/components/ui/date-field';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { useUserTimezone } from '@/hooks/useUserTimezone';
import { sessionId, type Session, type SessionFields } from '@/services/pocketbase/kitTime.service';
import { getCurrentDateInUserTimezone } from '@/utils/date/timezoneUtils';
import { SessionBreaks } from './SessionBreaks';
import { fieldClass, KitButton, KitHero, KitSheet, NumberField, type Kit } from './KitSheet';
import { durationWords, sessionDate, sessionFields } from './session';
import { adjustBreaks, clockLabel, clockText, elapsed, type Span } from './timer';

type Props = {
  kit: Kit;
  entry?: Session;
  timed: boolean;
  total?: number;
  pending: boolean;
  changed: boolean;
  close: () => void;
  cancel: () => void;
  save: (id: string, fields: SessionFields) => void;
  remove: (entry: Session) => void;
};

export function SessionEditor({
  kit,
  entry,
  timed,
  total,
  pending,
  changed,
  close,
  cancel,
  save,
  remove,
}: Props) {
  const zone = useUserTimezone();
  const formId = useId();
  const [id] = useState(sessionId);
  const [date, setDate] = useState(() =>
    entry ? sessionDate(entry, zone) : getCurrentDateInUserTimezone(zone)
  );
  const [timer, setTimer] = useState(entry?.timer);
  const recorded = timer?.pausedAt != null ? elapsed(timer, timer.pausedAt) : 0;
  const initial = timed ? Math.max(1, Math.round(recorded / 60000)) : (entry?.minutes ?? 0);
  const [hours, setHours] = useState(String(Math.floor(initial / 60)));
  const [minutes, setMinutes] = useState(String(initial % 60));
  const [note, setNote] = useState(entry?.note ?? '');
  const [error, setError] = useState('');
  const [addingBreak, setAddingBreak] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const fields = sessionFields(date, hours, minutes, zone, entry);
  const valid =
    fields && (date || (entry && !timer)) && (fields.minutes <= 59999 || (!timed && entry));

  function duration(n: number) {
    setHours(String(Math.floor(n / 60)));
    setMinutes(String(n % 60));
    setError('');
  }

  function correct(breaks: Span[]) {
    if (!timer) return;
    const adjusted = adjustBreaks(timer, breaks, Number(hours) * 60 + Number(minutes));
    if (typeof adjusted === 'string') {
      setError(adjusted);
      return;
    }
    duration(adjusted);
    setTimer({ ...timer, breaks });
    setAddingBreak(false);
  }

  if (confirm && entry && !changed)
    return (
      <KitSheet
        title="Delete this session?"
        kit={kit}
        close={() => setConfirm(false)}
        pending={pending}
        footer={
          <>
            <KitButton variant="link" disabled={pending} onClick={() => setConfirm(false)}>
              Cancel
            </KitButton>
            <KitButton variant="destructive" disabled={pending} onClick={() => remove(entry)}>
              Delete session
            </KitButton>
          </>
        }
      >
        The total time recorded for the kit drops by {durationWords(entry.minutes)}.
      </KitSheet>
    );

  return (
    <KitSheet
      title={timed ? 'Review session' : entry ? 'Edit session' : 'Add time'}
      kit={kit}
      close={close}
      cancel={cancel}
      pending={pending}
      footer={
        <>
          <KitButton variant="link" disabled={pending} onClick={cancel}>
            {timed ? 'Back to timer' : 'Cancel'}
          </KitButton>
          <KitButton type="submit" form={formId} disabled={pending || addingBreak || changed}>
            {timed ? 'Save session' : 'Save'}
          </KitButton>
        </>
      }
    >
      <form
        id={formId}
        noValidate
        onSubmit={event => {
          event.preventDefault();
          event.stopPropagation();
          if (pending || addingBreak || changed) return;
          if (!fields || !valid) {
            setError(
              !date && (!entry || timer)
                ? 'Enter a date.'
                : 'Check the date and enter at least one minute. Use whole hours and 0 to 59 minutes.'
            );
            return;
          }
          save(id, {
            ...(timed &&
              timer?.pausedAt != null && { ended_at: new Date(timer.pausedAt).toISOString() }),
            ...fields,
            ...(timer && { timer }),
            note,
          });
        }}
      >
        <fieldset disabled={pending || changed} className="grid min-w-0 gap-3.5">
          {changed && (
            <p className="text-destructive-text text-sm" role="alert">
              This session changed elsewhere.
            </p>
          )}
          {timed && timer ? (
            <div className="border-border/75 flex items-center justify-between gap-3 border-b pb-[15px]">
              <KitHero kit={kit} compact>
                Started {clockLabel(timer.start, zone)}
              </KitHero>
              <div className="grid shrink-0 gap-0.5 text-right tabular-nums">
                <strong className="text-lg leading-tight">{clockText(recorded)}</strong>
                <span className="text-muted-foreground text-sm">Recorded</span>
              </div>
            </div>
          ) : (
            <KitHero kit={kit}>{total !== undefined && durationWords(total) + ' logged'}</KitHero>
          )}
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor={formId + '-date'} className="font-semibold">
              Date
            </Label>
            <DateField
              id={formId + '-date'}
              inputClassName={fieldClass}
              value={date}
              onChange={setDate}
              clearable={!!entry && !timer}
              required={!entry || !!timer}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Hours" value={hours} change={setHours} />
            <NumberField label="Minutes" value={minutes} change={setMinutes} />
          </div>
          {timed && (
            <div className="grid grid-cols-4 gap-[7px]" role="group" aria-label="Adjust duration">
              {[-15, -5, 5, 15].map(n => (
                <KitButton
                  key={n}
                  variant="outline"
                  className="px-0 text-sm shadow-none"
                  onClick={() =>
                    duration(Math.max(1, Math.min(59999, Number(hours) * 60 + Number(minutes) + n)))
                  }
                >
                  {n < 0 ? '−' : '+'}
                  {Math.abs(n)} min
                </KitButton>
              ))}
            </div>
          )}
          {timer?.pausedAt != null && timer.pausedAt - timer.start >= 60000 && (
            <SessionBreaks
              timer={timer}
              end={timer.pausedAt}
              zone={zone}
              adding={addingBreak}
              toggle={adding => {
                setAddingBreak(adding);
                setError('');
              }}
              correct={correct}
            />
          )}
          {error && (
            <p className="text-destructive-text text-sm" role="alert">
              {error}
            </p>
          )}
          <div className="grid min-w-0 gap-1.5">
            <Label htmlFor={formId + '-note'} className="font-semibold">
              Note
            </Label>
            <Textarea
              id={formId + '-note'}
              className={fieldClass}
              rows={2}
              maxLength={5000}
              value={note}
              onChange={event => setNote(event.target.value)}
            />
          </div>
          {timed && !changed && valid && fields && total !== undefined && (
            <output className="text-muted-foreground flex flex-wrap items-center justify-between gap-2 py-1.5">
              Kit total after saving
              <b className="text-foreground font-semibold tabular-nums">
                {durationWords(total + fields.minutes)}
              </b>
            </output>
          )}
          {!timed && entry && (
            <KitButton
              variant="link"
              className="text-destructive-text"
              onClick={() => setConfirm(true)}
            >
              Delete session
            </KitButton>
          )}
        </fieldset>
      </form>
    </KitSheet>
  );
}
