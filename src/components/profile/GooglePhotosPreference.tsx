import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { GooglePhotosConnect } from '@/components/image/GooglePhotosButton';
import { useGooglePhotosConnection } from '@/hooks/useGooglePhotosPreference';
import { SettingsSection } from './SettingsSection';

export function GooglePhotosPreference() {
  const account = useGooglePhotosConnection();
  if (!account) return null;
  const { enabled, connection, disconnect } = account;
  return (
    <SettingsSection title="Photos">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          {enabled ? (
            <p className="text-sm font-medium">Google Photos</p>
          ) : (
            <Label htmlFor="google-photos">Google Photos</Label>
          )}
          <p id="google-photos-description" className="text-muted-foreground text-sm">
            Choose photos directly from your Google Photos library.
          </p>
        </div>
        {!enabled && (
          <GooglePhotosConnect>
            {start => (
              <Switch
                id="google-photos"
                aria-describedby="google-photos-description"
                checked={false}
                onCheckedChange={start}
              />
            )}
          </GooglePhotosConnect>
        )}
      </div>
      {enabled && (
        <div className="mt-3 space-y-3">
          {connection ? (
            <p role="status" className="text-sm">
              Connected as{' '}
              <span className="ph-no-capture ph-mask ph-ignore break-all">{connection.email}</span>
            </p>
          ) : (
            <p className="text-sm">Reconnect to choose photos from Google Photos.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {!connection && (
              <GooglePhotosConnect>
                {start => (
                  <Button id="google-photos" type="button" onClick={start}>
                    Reconnect
                  </Button>
                )}
              </GooglePhotosConnect>
            )}
            <Button type="button" variant="outline" onClick={disconnect}>
              Disconnect
            </Button>
          </div>
          <p className="text-muted-foreground text-sm">
            Disconnecting removes access in this browser. Manage permissions in your{' '}
            <a
              className="text-link underline"
              href="https://myaccount.google.com/connections"
              target="_blank"
              rel="noopener noreferrer"
            >
              Google Account
            </a>
            .
          </p>
        </div>
      )}
    </SettingsSection>
  );
}
