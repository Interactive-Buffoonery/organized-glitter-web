import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { useGooglePhotosPreference } from '@/hooks/useGooglePhotosPreference';
import { SettingsSection } from './SettingsSection';

export function GooglePhotosPreference() {
  const { key, enabled, setEnabled } = useGooglePhotosPreference();
  if (!key) return null;
  return (
    <SettingsSection title="Photos">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <Label htmlFor="google-photos">Google Photos</Label>
          <p id="google-photos-description" className="text-muted-foreground text-sm">
            Choose photos directly from your Google Photos library.
          </p>
        </div>
        <Switch
          id="google-photos"
          aria-describedby="google-photos-description"
          checked={enabled}
          onCheckedChange={setEnabled}
        />
      </div>
    </SettingsSection>
  );
}
