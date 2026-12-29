import type { FormEvent } from 'react';
import { EyeOff, Loader2, Pencil } from 'lucide-react';
import { Section, SectionHeading } from '@/components/shared/Section';
import { Button } from '@/components/ui/button';
import { DateField } from '@/components/ui/date-field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { ColoringPageDTO } from '@/services/pocketbase/coloring.service';
import { formatDateInUserTimezone } from '@/utils/date/timezoneUtils';

const formatRevealedDate = (date: string, userTimezone: string) =>
  formatDateInUserTimezone(date, userTimezone);

interface ColoringPageMysteryRevealSectionProps {
  page: ColoringPageDTO;
  userTimezone: string;
  isEditingReveal: boolean;
  revealedSubject: string;
  revealedDate: string;
  disabled?: boolean;
  onStartEditing: () => void;
  onCancelEditing: () => void;
  onRevealedSubjectChange: (revealedSubject: string) => void;
  onRevealedDateChange: (revealedDate: string) => void;
  onRevealSubmit: () => void;
  onClearReveal: () => void;
}

export function ColoringPageMysteryRevealSection({
  page,
  userTimezone,
  isEditingReveal,
  revealedSubject,
  revealedDate,
  disabled = false,
  onStartEditing,
  onCancelEditing,
  onRevealedSubjectChange,
  onRevealedDateChange,
  onRevealSubmit,
  onClearReveal,
}: ColoringPageMysteryRevealSectionProps) {
  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    onRevealSubmit();
  };

  if (isEditingReveal) {
    const revealLabel = page.revealedSubject ? 'Edit reveal' : 'Reveal mystery';

    return (
      <Section landmark={false}>
        <form onSubmit={handleSubmit} className="space-y-4" aria-label={`${revealLabel} form`}>
          <SectionHeading>{revealLabel}</SectionHeading>
          <div>
            <Label htmlFor="revealed-subject" className="sr-only">
              Revealed subject
            </Label>
            <Input
              id="revealed-subject"
              value={revealedSubject}
              onChange={event => onRevealedSubjectChange(event.target.value)}
              placeholder="Buzz Lightyear"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="revealed-date">Revealed on (optional)</Label>
            <DateField
              id="revealed-date"
              value={revealedDate}
              onChange={onRevealedDateChange}
              calendarLabel="reveal date"
            />
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button type="button" variant="outline" onClick={onCancelEditing}>
              Cancel
            </Button>
            <Button type="submit" disabled={!revealedSubject.trim() || disabled}>
              {disabled && <Loader2 className="mr-2 size-4 animate-spin" />}
              Save reveal
            </Button>
          </div>
        </form>
      </Section>
    );
  }

  if (page.revealedSubject) {
    return (
      <Section landmark={false}>
        <div>
          <SectionHeading>Revealed</SectionHeading>
          <p className="mt-2 text-lg font-semibold">{page.revealedSubject}</p>
          {page.revealedAt ? (
            <p className="text-muted-foreground mt-1 text-sm">
              revealed {formatRevealedDate(page.revealedAt, userTimezone)}
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClearReveal}
            disabled={disabled}
          >
            <EyeOff className="mr-2 size-4" />
            Mark unrevealed
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={onStartEditing}>
            <Pencil className="mr-2 size-4" />
            Edit reveal
          </Button>
        </div>
      </Section>
    );
  }

  return (
    <Section landmark={false} className="flex items-center justify-between gap-3">
      <p className="text-sm font-medium">What did the mystery turn out to be?</p>
      <div>
        <Button type="button" variant="link" className="min-h-11 px-0" onClick={onStartEditing}>
          Reveal
        </Button>
      </div>
    </Section>
  );
}
