import { Link } from 'react-router-dom';
import {
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from '@/components/ui/dropdown-menu';
import { useUserProfileQuery } from '@/hooks/queries/useUserProfileQuery';
import { PALETTES } from '@/lib/theme';

export function ThemeShortcut({
  userId,
  closeDrawer,
}: {
  userId: string;
  closeDrawer?: () => void;
}) {
  const { data: profile } = useUserProfileQuery(userId);
  if (!profile?.palette || profile.lastSeenAnnouncement === undefined) return null;

  const label = PALETTES.find(option => option.value === profile.palette)?.label;
  if (!label) return null;
  const current = `Current theme: ${label}`;
  const link = (
    <Link
      to="/profile#color-palette"
      onClick={closeDrawer}
      className={
        closeDrawer
          ? 'text-primary flex min-h-11 items-center font-medium'
          : 'text-primary font-medium'
      }
    >
      Choose a theme in Settings
    </Link>
  );

  if (closeDrawer) {
    return (
      <div className="border-border/60 border-t px-4 pt-3 pb-1 text-sm">
        <p className="font-semibold">{current}</p>
        {link}
      </div>
    );
  }

  return (
    <>
      <DropdownMenuSeparator className="bg-border" />
      <DropdownMenuLabel className="pb-0">{current}</DropdownMenuLabel>
      <DropdownMenuItem asChild>{link}</DropdownMenuItem>
    </>
  );
}
