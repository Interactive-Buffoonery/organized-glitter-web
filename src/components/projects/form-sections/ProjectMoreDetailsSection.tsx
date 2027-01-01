import { betaFeature } from '@/lib/releaseFeatures';
import { KitTime } from '@/features/kit-time/KitTime';
import { useContext, useState } from 'react';
import SegmentedControl from '@/components/shared/SegmentedControl';
import { ChevronDown, Star } from 'lucide-react';
import { AuthContext } from '@/contexts/AuthContext';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import type { ProjectFormFieldErrors } from '@/schemas/project.schema';
import type { Project, ProjectFormValues } from '@/types/project';
import { FieldError, type ProjectFormFieldChange } from './ProjectFormSectionPrimitives';
import { getErrorId } from './projectFormSectionUtils';

const currencies = Intl.supportedValuesOf('currency');
const labels = { price: 'Price', shippingCost: 'Shipping', tax: 'Tax', totalPaid: 'Total paid' };
type Amount = keyof typeof labels;
const extras = ['shippingCost', 'tax', 'totalPaid'] as const;

type KitDetailsProps = {
  savedProject?: Project;
  formData: ProjectFormValues;
  onFieldChange: ProjectFormFieldChange;
  fieldErrors: ProjectFormFieldErrors;
  isSubmitting: boolean;
};

function KitCosts({
  formData,
  onFieldChange,
  fieldErrors,
  isSubmitting,
  hasExtras,
  hasPrice,
  invalidExtra,
}: KitDetailsProps & { hasExtras: boolean; hasPrice: boolean; invalidExtra: boolean }) {
  const accountCurrency = useContext(AuthContext)?.user?.default_currency;
  const [showExtra, setShowExtra] = useState<boolean>();
  const details = (showExtra ?? hasExtras) || invalidExtra;
  const currency = formData.currency ?? (hasPrice || hasExtras ? '' : accountCurrency || '');
  const currencySymbol =
    currency && /^[A-Z]{3}$/.test(currency)
      ? new Intl.NumberFormat(undefined, {
          style: 'currency',
          currency,
          currencyDisplay: 'narrowSymbol',
        })
          .formatToParts(0)
          .find(part => part.type === 'currency')?.value
      : '';

  const symbol = currencySymbol && currencySymbol.length <= 2 ? currencySymbol : '';

  function amount(key: Amount) {
    return (
      <div className="min-w-0 space-y-2">
        <Label htmlFor={key}>{labels[key]}</Label>
        <div className="relative">
          {symbol && (
            <span className="text-muted-foreground pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm">
              {symbol}
            </span>
          )}
          <Input
            id={key}
            className={symbol ? 'min-h-11 pl-9' : 'min-h-11'}
            inputMode="decimal"
            disabled={isSubmitting}
            value={formData[key] ?? ''}
            onChange={event => {
              if (currency && formData.currency === undefined) onFieldChange('currency', currency);
              onFieldChange(key, event.target.value.replace(',', '.'));
            }}
            aria-invalid={!!fieldErrors[key]}
            aria-describedby={fieldErrors[key] ? getErrorId(key) : undefined}
          />
        </div>
        <FieldError field={key} message={fieldErrors[key]} />
      </div>
    );
  }

  return (
    <>
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3">
        {amount('price')}
        <div className="space-y-2">
          <Label htmlFor="currency">Currency</Label>
          <div className="relative">
            <select
              id="currency"
              aria-invalid={!!fieldErrors.currency}
              aria-describedby={fieldErrors.currency ? getErrorId('currency') : undefined}
              disabled={isSubmitting}
              className="border-input focus-visible:ring-ring/50 h-11 w-full appearance-none rounded-md border bg-transparent pr-7 pl-3 text-base shadow-xs focus-visible:ring-2 md:text-sm"
              value={currency}
              onChange={event => onFieldChange('currency', event.target.value)}
            >
              <option value="">Not set</option>
              {currency && !currencies.includes(currency) && (
                <option value={currency}>{currency}</option>
              )}
              {currencies.map(code => (
                <option key={code}>{code}</option>
              ))}
            </select>
            <ChevronDown
              aria-hidden
              className="pointer-events-none absolute top-1/2 right-2 size-4 -translate-y-1/2"
            />
          </div>
          <FieldError field="currency" message={fieldErrors.currency} />
        </div>
      </div>
      <Button
        type="button"
        variant="ghost"
        className="text-primary min-h-11 w-full justify-between px-0 text-sm"
        aria-expanded={details}
        aria-controls="extra-costs"
        onClick={() => setShowExtra(!details)}
      >
        Shipping, tax and total <ChevronDown aria-hidden className={details ? 'rotate-180' : ''} />
      </Button>
      <div id="extra-costs" hidden={!details} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {amount('shippingCost')}
          {amount('tax')}
        </div>
        {amount('totalPaid')}
      </div>
    </>
  );
}

export function ProjectMoreDetailsSection(props: KitDetailsProps) {
  const { formData, fieldErrors, onFieldChange, isSubmitting } = props;
  const hasExtras = extras.some(key => formData[key] != null && formData[key] !== '');
  const hasPrice = formData.price != null && formData.price !== '';
  const [expanded, setExpanded] = useState<boolean>();
  const showTime = props.savedProject && betaFeature('og-kit-time');
  if (!betaFeature('og-kit-details'))
    return showTime && props.savedProject ? (
      <KitTime compact project={props.savedProject} key={props.savedProject.id} />
    ) : null;
  const invalidExtra = extras.some(key => fieldErrors[key]);
  const open =
    (expanded ??
      (hasPrice ||
        hasExtras ||
        !!formData.currency ||
        !!formData.rating ||
        !!formData.outcome ||
        (showTime && !!props.savedProject?.totalMinutes))) ||
    invalidExtra ||
    !!fieldErrors.price ||
    !!fieldErrors.rating ||
    !!fieldErrors.outcome ||
    !!fieldErrors.currency;
  return (
    <section className="border-border/60 mt-6 space-y-4 border-t pt-6">
      <Button
        type="button"
        variant="ghost"
        className="bg-primary/15 text-foreground min-h-12 w-full justify-between px-3 text-left whitespace-normal"
        aria-expanded={open}
        aria-controls="kit-more-details"
        onClick={() => setExpanded(!open)}
      >
        {showTime ? 'Cost, rating, time & outcome' : 'Cost, rating & outcome'}{' '}
        <ChevronDown aria-hidden className={open ? 'rotate-180' : ''} />
      </Button>
      <div id="kit-more-details" hidden={!open} className="space-y-3">
        <KitCosts
          {...props}
          hasExtras={hasExtras}
          hasPrice={hasPrice}
          invalidExtra={invalidExtra}
        />
        <fieldset disabled={isSubmitting} className="min-w-0 space-y-1">
          <legend className="text-sm font-medium">Rating</legend>
          <div className="flex flex-wrap items-center">
            <div className="flex">
              {[1, 2, 3, 4, 5].map(stars => (
                <label
                  key={stars}
                  className="relative flex size-11 cursor-pointer items-center justify-center"
                >
                  <input
                    type="radio"
                    className="peer sr-only"
                    name="rating"
                    value={stars}
                    aria-label={stars === 1 ? '1 star' : stars + ' stars'}
                    checked={formData.rating === stars}
                    onChange={() => onFieldChange('rating', stars)}
                  />
                  <Star
                    aria-hidden
                    className={`peer-focus-visible:ring-ring size-6 rounded-sm fill-current peer-focus-visible:ring-2 ${stars <= (formData.rating ?? 0) ? 'text-primary' : 'text-muted-foreground/40'}`}
                  />
                </label>
              ))}
            </div>
            {formData.rating != null && (
              <Button
                type="button"
                variant="link"
                className="min-h-11 px-1"
                onClick={() => onFieldChange('rating', null)}
              >
                Clear rating
              </Button>
            )}
          </div>
          <FieldError field="rating" message={fieldErrors.rating} />
        </fieldset>
        {showTime && props.savedProject && (
          <KitTime key={props.savedProject.id} compact project={props.savedProject} />
        )}
        <div className="space-y-2">
          <Label>Kept or gifted</Label>
          <SegmentedControl
            ariaLabel="Kept or gifted"
            variant="glass"
            buttonClassName="min-h-11 px-1"
            value={formData.outcome ?? ''}
            options={[
              { value: 'kept', label: 'Kept' },
              { value: 'gifted', label: 'Gifted' },
              { value: '', label: 'Not set' },
            ]}
            onValueChange={value => onFieldChange('outcome', value || null)}
            disabled={isSubmitting}
          />
          <FieldError field="outcome" message={fieldErrors.outcome} />
        </div>
      </div>
    </section>
  );
}
