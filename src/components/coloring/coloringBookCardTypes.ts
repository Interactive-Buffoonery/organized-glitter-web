import type { ColoringBookDTO } from '@/services/pocketbase/coloring.service';

export interface ColoringBookCardData extends ColoringBookDTO {
  activity?: { date: string; kind: 'Note' | 'Progress'; pageNumber: number };
}
