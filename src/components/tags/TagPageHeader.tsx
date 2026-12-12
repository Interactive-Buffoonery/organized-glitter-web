/**
 * Tag Page Header Component
 * @author @serabi
 * @created 2025-01-09
 */

import React from 'react';
import { ManageListHeader } from '@/components/manage-lists/ManageListsLayout';
import AddTagDialog from './AddTagDialog';

/**
 * TagPageHeader Component
 *
 * Renders the header section for the Tag page including title and "Add Tag" dialog.
 */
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
