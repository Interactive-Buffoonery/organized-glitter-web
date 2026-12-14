import { pb } from '@/lib/pocketbase';
import { gemsFlowService } from './gemsFlow.service';

export function createGemsFlowClient(accountId: string) {
  return gemsFlowService(pb, accountId);
}
