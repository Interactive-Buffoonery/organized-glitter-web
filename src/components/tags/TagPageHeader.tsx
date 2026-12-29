import React from 'react';
import { ManageListHeader } from '@/components/manage-lists/ManageListsLayout';
import AddTagDialog from './AddTagDialog';

interface TagPageHeaderProps {
  showDiamond: boolean;
  showColoring: boolean;
}

const TagPageHeader = ({ showDiamond, showColoring }: TagPageHeaderProps) => (
  <ManageListHeader
    title="Tags"
    action={
      (showDiamond || showColoring) && (
        <AddTagDialog showDiamond={showDiamond} showColoring={showColoring} />
      )
    }
  />
);

export default React.memo(TagPageHeader);
