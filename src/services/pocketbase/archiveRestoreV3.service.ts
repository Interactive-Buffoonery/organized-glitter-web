import { z } from 'zod';

import { pb } from '@/lib/pocketbase';
import { abortableWait } from '@/utils/abortableWait';

import {
  ARCHIVE_FILE_ROLES,
  type ArchiveItemV3,
  type ArchiveFileRole,
} from '@/features/import-export/archive/v3/types';

export interface ArchiveRestoreCapabilities {
  restoreSchemaVersions: number[];
  multipartRestore: boolean;
  maxPartBytes: number;
  maxAssetBytesByRole: Record<ArchiveFileRole, number>;
  maxRestoreRequestChars: number;
  maxMetadataStringChars: number;
  maxMetadataListEntries: number;
  maxMetadataListEntryChars: number;
  maxMetadataNumber: number;
  maxAssetPosition: number;
  receiptVersion: number;
}

export interface RestoreArchiveItemRequest {
  backupId: string;
  partNumber: number;
  partCount: number;
  inventoryDigest: string;
  item: ArchiveItemV3;
}

const restoreOutcome = z.enum(['created', 'already_applied']);
const restoreReceipt = z.object({
  outcome: restoreOutcome,
  itemId: z.string(),
  targetRecordId: z.string().trim().min(1),
  scaffoldedParentCount: z.int().min(0).max(2),
  assetOutcomes: z.array(z.object({ assetId: z.string(), outcome: restoreOutcome })),
});

export type RestoreArchiveItemResponse = z.infer<typeof restoreReceipt>;

export function parseRestoreItemResponse(
  item: ArchiveItemV3,
  value: unknown
): RestoreArchiveItemResponse {
  const receipt = restoreReceipt.safeParse(value);
  if (
    !receipt.success ||
    receipt.data.itemId !== item.itemId ||
    receipt.data.assetOutcomes.length !== item.assets.length ||
    receipt.data.assetOutcomes.some((asset, index) => asset.assetId !== item.assets[index].assetId)
  ) {
    // As with a lost response, a TypeError stops the importer before the next write.
    throw new TypeError(
      'Restore stopped because the server did not confirm this item. Retry the same backup.'
    );
  }
  return receipt.data;
}

export interface RestoreArchiveItemInput {
  request: RestoreArchiveItemRequest;
  assets: ReadonlyMap<string, Blob>;
  signal?: AbortSignal;
}

class ServerUpdateRequiredError extends Error {
  readonly reason = 'server_update_required';

  constructor() {
    super('This server must be updated before multipart backups can be restored.');
    this.name = 'ServerUpdateRequiredError';
  }
}

function parseArchiveRestoreCapabilities(value: unknown): ArchiveRestoreCapabilities {
  const candidate = value as Partial<ArchiveRestoreCapabilities> | null;
  if (
    !candidate ||
    !Array.isArray(candidate.restoreSchemaVersions) ||
    !candidate.restoreSchemaVersions.includes(3) ||
    candidate.multipartRestore !== true ||
    candidate.receiptVersion !== 1 ||
    !Number.isSafeInteger(candidate.maxPartBytes) ||
    candidate.maxPartBytes! <= 0 ||
    !candidate.maxAssetBytesByRole ||
    ARCHIVE_FILE_ROLES.some(
      role =>
        !Number.isSafeInteger(candidate.maxAssetBytesByRole?.[role]) ||
        candidate.maxAssetBytesByRole![role] <= 0
    ) ||
    ![
      'maxRestoreRequestChars',
      'maxMetadataStringChars',
      'maxMetadataListEntries',
      'maxMetadataListEntryChars',
      'maxMetadataNumber',
      'maxAssetPosition',
    ].every(
      key =>
        Number.isSafeInteger(candidate[key as keyof ArchiveRestoreCapabilities]) &&
        (candidate[key as keyof ArchiveRestoreCapabilities] as number) > 0
    )
  ) {
    throw new ServerUpdateRequiredError();
  }
  return candidate as ArchiveRestoreCapabilities;
}

const RATE_LIMIT_WAIT_MS = 2000;
const RATE_LIMIT_RETRIES = 9;

export const ArchiveRestoreV3Service = {
  async getCapabilities(signal?: AbortSignal): Promise<ArchiveRestoreCapabilities> {
    try {
      const response = await pb.send<ArchiveRestoreCapabilities>('/api/archive/capabilities', {
        method: 'GET',
        signal,
        requestKey: null,
      });
      return parseArchiveRestoreCapabilities(response);
    } catch (error) {
      if (signal?.aborted) throw error;
      if (
        (error as { status?: number })?.status !== 404 &&
        !(error instanceof ServerUpdateRequiredError)
      )
        throw error;
      throw new ServerUpdateRequiredError();
    }
  },

  async restoreItem(input: RestoreArchiveItemInput): Promise<RestoreArchiveItemResponse> {
    const formData = new FormData();
    formData.append('request', JSON.stringify(input.request));
    for (const descriptor of input.request.item.assets) {
      const asset = input.assets.get(descriptor.assetId);
      if (!asset) throw new Error(`Prepared archive asset is missing: ${descriptor.assetId}`);
      formData.append(
        `asset:${descriptor.assetId}`,
        asset,
        descriptor.originalFilename ?? descriptor.path.split('/').at(-1) ?? descriptor.assetId
      );
    }
    for (let retries = 0; ; retries += 1) {
      try {
        const response = await pb.send<unknown>('/api/archive/v3/restore-item', {
          method: 'POST',
          body: formData,
          signal: input.signal,
          requestKey: null,
        });
        return parseRestoreItemResponse(input.request.item, response);
      } catch (error) {
        // The server refuses rate-limited requests before any restore code runs.
        if ((error as { status?: number })?.status !== 429 || retries === RATE_LIMIT_RETRIES)
          throw error;
      }
      await abortableWait(RATE_LIMIT_WAIT_MS, input.signal);
    }
  },
};
