import { useId, useState } from 'react';
import { CalendarDays } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { DateField } from '@/components/ui/date-field';
import { Label } from '@/components/ui/label';
import { formatDateOnlyForDisplay } from '@/utils/date/timezoneUtils';
import { journalDayRange } from './notesJournalUrl';
import type { useNotesJournalUrl } from './useNotesJournalUrl';

export function NotesJournalDates({ journal }: { journal: ReturnType<typeof useNotesJournalUrl> }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const dates = journalDayRange(from, to);
  const allDates = !journal.datesForQuery;
  return (
    <div className="space-y-1">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant={allDates ? 'secondary' : 'outline'}
          aria-pressed={allDates}
          onClick={() => journal.set({ dates: null, year: 'all', suggest: null })}
        >
          All dates
        </Button>
        <Dialog
          open={open}
          onOpenChange={next => {
            if (next) {
              setFrom(journal.datesForQuery?.from ?? '');
              setTo(journal.datesForQuery?.to ?? '');
            }
            setOpen(next);
          }}
        >
          <DialogTrigger asChild>
            <Button
              type="button"
              variant={allDates ? 'outline' : 'secondary'}
              aria-pressed={!allDates}
            >
              <CalendarDays aria-hidden />
              {journal.datesForQuery
                ? `${formatDateOnlyForDisplay(journal.datesForQuery.from, 'MMM d, yyyy')} to ${formatDateOnlyForDisplay(journal.datesForQuery.to, 'MMM d, yyyy')}`
                : 'Dates'}
            </Button>
          </DialogTrigger>
          <DialogContent aria-describedby={undefined}>
            <DialogTitle>Dates</DialogTitle>
            <form
              className="space-y-4"
              onSubmit={event => {
                event.preventDefault();
                if (!dates) return;
                journal.set({ dates, year: 'all', suggest: null });
                setOpen(false);
              }}
            >
              <div className="space-y-1">
                <Label htmlFor={`${id}-from`}>From</Label>
                <DateField
                  id={`${id}-from`}
                  required
                  value={from}
                  onChange={setFrom}
                  calendarLabel="start date"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor={`${id}-to`}>To</Label>
                <DateField
                  id={`${id}-to`}
                  required
                  value={to}
                  onChange={setTo}
                  calendarLabel="end date"
                />
              </div>
              <Button type="submit" disabled={!dates}>
                Apply dates
              </Button>
            </form>
          </DialogContent>
        </Dialog>
      </div>
      {journal.suggestedName && (
        <p className="text-muted-foreground text-sm">Dates from {journal.suggestedName}</p>
      )}
    </div>
  );
}
