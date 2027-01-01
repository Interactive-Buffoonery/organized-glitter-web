import type PocketBase from 'pocketbase';
import { ClientResponseError } from 'pocketbase';
import type { GemsflowImportItemsResponse, ProjectsResponse } from '@/types/pocketbase.types';
import type { GemsFlowLibraryKit, GemsFlowFill } from '@/features/import-export/gemsflow/match';
import type {
  GemsFlowPhoto,
  GemsFlowCustomColor,
  GemsFlowDrillStock,
  GemsFlowTimeEntry,
  GemsFlowKitColor,
} from '@/features/import-export/gemsflow/reader';

type Identity = { batch: string; source: string };
type Apply = Identity & {
  digest: string;
  project?: string;
  fields: GemsFlowFill;
  pending: string[];
  timeEntries?: Omit<GemsFlowTimeEntry, 'itemId' | 'kitItemId'>[];
  kitColors?: Omit<GemsFlowKitColor, 'itemId' | 'kitItemId'>[];
};
type Kit = ProjectsResponse<
  unknown,
  {
    company?: { name: string };
    artist?: { name: string };
    project_tags_via_project?: { tag: string }[];
  }
>;
type Receipt = Pick<
  GemsflowImportItemsResponse,
  'batch' | 'source' | 'project' | 'digest' | 'pending' | 'created'
>;
export type GemsFlowService = ReturnType<typeof gemsFlowService>;

/** The account's other import was still running after every retry. */
export class GemsFlowBusyError extends Error {}

export function gemsFlowService(client: PocketBase, accountId: string, patienceMs = 120_000) {
  function checkAccount() {
    if (!accountId || !client.authStore.isValid || client.authStore.record?.id !== accountId)
      throw new Error('Import account changed.');
  }
  async function send<T extends string>(action: string, data: Identity, file?: File) {
    const request = JSON.stringify({ ...data, accountId });
    const form = new FormData();
    if (file) {
      form.set('request', request);
      form.set('photo', file);
    }
    const giveUpAt = Date.now() + patienceMs;
    for (let wait = 250; ; wait = Math.min(wait * 2, 8000)) {
      checkAccount();
      try {
        const response = await client.send<{ outcome: T }>('/api/gemsflow/' + action, {
          method: 'POST',
          body: file ? form : { request },
          requestKey: null,
        });
        checkAccount();
        return response.outcome;
      } catch (error) {
        if (!(error instanceof ClientResponseError) || error.status !== 409) throw error;
        if (Date.now() + wait > giveUpAt) throw new GemsFlowBusyError();
      }
      await new Promise(resolve => setTimeout(resolve, wait));
    }
  }
  async function history(batch?: string) {
    checkAccount();
    const records = await client.collection('gemsflow_import_items').getFullList<Receipt>({
      filter: client.filter(
        batch ? 'user = {:accountId} && batch = {:batch}' : 'user = {:accountId}',
        { accountId, batch: batch ?? '' }
      ),
      fields: 'batch,source,project,digest,pending,created',
      sort: '-created',
      requestKey: null,
    });
    checkAccount();
    return records;
  }
  async function library(): Promise<GemsFlowLibraryKit[]> {
    checkAccount();
    const options = {
      filter: client.filter('user = {:accountId}', { accountId }),
      requestKey: null,
    };
    const references = async (name: string) =>
      new Set(
        (
          await client
            .collection(name)
            .getFullList<{ project: string }>({ ...options, fields: 'project' })
        ).map(row => row.project)
      );
    const [kits, entries, colors, receipts] = await Promise.all([
      client
        .collection('projects')
        .getFullList<Kit>({ ...options, expand: 'company,artist,project_tags_via_project' }),
      references('time_entries'),
      references('kit_colors'),
      history(),
    ]);
    checkAccount();
    const sources = new Map<string, string[]>();
    for (const receipt of receipts) {
      if (!receipt.project) continue;
      const ids = sources.get(receipt.project) ?? [];
      ids.push(receipt.source);
      sources.set(receipt.project, ids);
    }
    return kits.map(k => ({
      id: k.id,
      title: k.title,
      company: k.expand?.company?.name,
      artist: k.expand?.artist?.name,
      tags: k.expand?.project_tags_via_project?.map(t => t.tag),
      notes: k.general_notes,
      width: k.width || undefined,
      height: k.height || undefined,
      colorCount: k.color_count || undefined,
      totalDiamonds: k.total_diamonds || undefined,
      drillShape: k.drill_shape,
      drillCoverage: k.drill_coverage,
      sourceUrl: k.source_url,
      outcome: k.outcome,
      rating: k.rating,
      currency: k.currency,
      price: k.price_has_value ? k.price : undefined,
      shippingCost: k.shipping_cost_has_value ? k.shipping_cost : undefined,
      tax: k.tax_has_value ? k.tax : undefined,
      totalCost: k.total_paid_has_value ? k.total_paid : undefined,
      datePurchased: k.date_purchased,
      dateReceived: k.date_received,
      dateStarted: k.date_started,
      dateCompleted: k.date_completed,
      hasCover: !!k.image,
      hasTimeEntries: entries.has(k.id),
      hasKitColors: colors.has(k.id),
      gemsFlowItemIds: sources.get(k.id),
    }));
  }
  return {
    checkAccount,
    history,
    library,
    applyList: (
      data: Identity & {
        digest: string;
        fields: Omit<GemsFlowCustomColor, 'itemId'> | Omit<GemsFlowDrillStock, 'itemId'>;
      }
    ) => send<'created' | 'already_imported'>('apply', data),
    apply: (data: Apply) => send<'created' | 'filled' | 'already_imported'>('apply', data),
    upload: (
      data: Identity & { digest: string; photo: Omit<GemsFlowPhoto, 'kitItemId' | 'path'> },
      file: File
    ) => send<'uploaded' | 'already_uploaded' | 'kept' | 'absent'>('photo', data, file),
    undo: ({ batch, source }: Identity) =>
      send<'removed' | 'restored' | 'kept' | 'absent'>('undo', { batch, source }),
  };
}
