import { Link } from 'react-router-dom';
import { betaSite } from '@/constants/betaSite';

export function CompactHomeLink() {
  return (
    <Link
      to="/overview"
      aria-label={betaSite ? 'Organized Glitter Beta home' : 'Organized Glitter home'}
      className="focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-xl focus-visible:ring-2 focus-visible:outline-none lg:hidden"
    >
      <img src="/images/logo.png" alt="" className="size-9 object-contain" />
    </Link>
  );
}
