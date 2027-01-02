import { useId, useState } from 'react';
import { Plus } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { fieldClass, KitButton } from './KitSheet';
import { durationWords } from './session';
import { breakMinutes, breakTime, clockLabel, wallTime, type Span, type Timer } from './timer';

type Props = {
  timer: Timer;
  end: number;
  zone: string;
  adding: boolean;
  toggle: (adding: boolean) => void;
  correct: (breaks: Span[]) => void;
};

export function SessionBreaks({ timer, end, zone, adding, toggle, correct }: Props) {
  const id = useId();
  const { start, breaks } = timer;
  const minutes = breakMinutes(timer);
  const day = wallTime(start, zone).slice(0, 10);
  const overnight = day !== wallTime(end, zone).slice(0, 10);
  const label = (ms: number) => clockLabel(ms, zone, overnight);
  const value = (ms: number) => wallTime(ms, zone).slice(overnight ? 0 : 11);
  const [from, setFrom] = useState(() => value(Math.max(start, end - 900000)));
  const [to, setTo] = useState(() => value(end));
  const stamp = (time: string) => breakTime(overnight ? time : day + 'T' + time, zone);
  const input = (name: string, time: string, change: (time: string) => void) => (
    <div className="grid min-w-0 grid-cols-1 gap-1.5">
      <Label htmlFor={id + name} className="font-semibold">
        {name}
      </Label>
      <Input
        id={id + name}
        type={overnight ? 'datetime-local' : 'time'}
        min={value(start)}
        max={value(end)}
        className={cn(fieldClass, 'box-border max-w-full appearance-none px-1.5')}
        value={time}
        onChange={event => change(event.target.value)}
      />
    </div>
  );

  if (adding)
    return (
      <div className="border-border/75 -my-1.5 grid min-w-0 gap-2.5 border-t pt-3.5">
        <span className="text-muted-foreground text-sm">
          Session from {label(start)} to {label(end)}
        </span>
        <div className={cn('grid min-w-0 gap-3', !overnight && 'grid-cols-2')}>
          {input('From', from, setFrom)}
          {input('To', to, setTo)}
        </div>
        <div className="flex items-center justify-between">
          <KitButton variant="link" onClick={() => toggle(false)}>
            Cancel
          </KitButton>
          <KitButton
            variant="outline"
            onClick={() =>
              correct([...breaks, [from === value(start) ? start : stamp(from), stamp(to)]])
            }
          >
            Apply break
          </KitButton>
        </div>
      </div>
    );

  return (
    <div className="-my-1.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-muted-foreground text-sm">
          {minutes > 0 && durationWords(minutes) + ' on break'}
        </span>
        <KitButton
          variant="link"
          onClick={() => {
            setFrom(value(Math.max(start, end - 900000)));
            setTo(value(end));
            toggle(true);
          }}
        >
          <Plus aria-hidden />
          Add break
        </KitButton>
      </div>
      {breaks.map(([a, b], index) => (
        <div key={a + '-' + b} className="flex flex-wrap items-center justify-between gap-2">
          <span>
            {label(a)} to {label(b)}
          </span>
          <KitButton variant="link" onClick={() => correct(breaks.filter((_, i) => i !== index))}>
            Remove
          </KitButton>
        </div>
      ))}
    </div>
  );
}
