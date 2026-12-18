import { pb } from '@/lib/pocketbase';
import { Collections } from '@/types/pocketbase.types';
import {
  purchaseRow,
  timeRow,
  type KitReport,
  type Purchase,
  type Session,
} from '@/utils/kitReports';

export async function loadKitReport(
  report: KitReport,
  user: string,
  zone: string,
  signal: AbortSignal
) {
  if (report === 'Spending') {
    const kits = await pb.collection(Collections.Projects).getFullList<Purchase>({
      filter: pb.filter('user = {:user} && (date_purchased != "" || total_paid_has_value = true)', {
        user,
      }),
      fields:
        'id,title,company,expand.company.name,date_purchased,currency,total_paid,total_paid_has_value',
      expand: 'company',
      sort: '-date_purchased,id',
      signal,
    });
    return kits.map(purchaseRow);
  }
  const sessions = await pb.collection(Collections.TimeEntries).getFullList<Session>({
    filter: pb.filter('user = {:user} && (started_at = "" || ended_at != "")', { user }),
    fields: 'id,project,expand.project.title,started_at,ended_at,minutes',
    expand: 'project',
    sort: '-ended_at,id',
    signal,
  });
  return sessions
    .flatMap(entry => timeRow(entry, zone))
    .sort((a, b) => b.date.localeCompare(a.date));
}
