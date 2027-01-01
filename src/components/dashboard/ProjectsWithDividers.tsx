import React from 'react';
import type { useSortDividers } from '@/hooks/useSortDividers';
import { mobile } from '@/preview/mobile';
import type { ProjectType } from '@/types/project';

const CHUNK_SIZE = 48;
const FIRST_PAGE_SIZE = 100;
const chunkHeights = new Map<string, number>();

/**
 * Lets the browser skip kits that are far off screen. Without this, adding kits
 * restyles every card already in the list. Heights are kept, so going back finds
 * each kit in the same place before it is drawn. CSS can remember them itself
 * (`auto`), but Safari then keeps the old height after a chunk gains kits.
 *
 * Measuring and then skipping draws the list twice, so a first visit waits to do
 * it until there is more than one page of kits.
 */
function Chunk({
  id,
  isLongList,
  children,
}: {
  id: string;
  isLongList: boolean;
  children: React.ReactNode;
}) {
  const chunk = React.useRef<HTMLDivElement>(null);
  const content = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    if (!chunk.current || !content.current) return;
    const { style } = chunk.current;
    const element = content.current;
    const knownHeight = chunkHeights.get(id);
    const canSkip = isLongList || knownHeight !== undefined;
    const keepHeight = (height: number) => {
      // Skipped content measures as zero.
      if (!height) return;
      chunkHeights.set(id, height);
      if (canSkip) style.containIntrinsicBlockSize = `${height}px`;
    };
    style.contentVisibility = 'visible';
    if (canSkip) {
      keepHeight(knownHeight ?? element.getBoundingClientRect().height);
      style.contentVisibility = 'auto';
    }
    const observer = new ResizeObserver(([entry]) => keepHeight(entry.borderBoxSize[0].blockSize));
    observer.observe(element);
    return () => observer.disconnect();
  }, [id, isLongList]);

  // Off-screen skipping clips at the edge, so the padding leaves room for focus rings.
  return (
    <div ref={chunk} className="-m-1">
      <div ref={content} className="p-1">
        {children}
      </div>
    </div>
  );
}

interface ProjectsWithDividersProps {
  projects: ProjectType[];
  dividers: ReturnType<typeof useSortDividers>['dividers'];
  /** Give each kit its id as the key. */
  renderProject: (project: ProjectType) => React.ReactElement;
  dividerClassName: string;
  className: string;
  style?: React.CSSProperties;
  /** A number of kits that always fills whole rows. */
  columns: number;
  /** Changes whenever the same kits would take up a different height. */
  layoutKey: string;
}

export function ProjectsWithDividers({
  projects,
  dividers,
  renderProject,
  dividerClassName,
  className,
  style,
  columns,
  layoutKey,
}: ProjectsWithDividersProps) {
  const dividerByIndex = new Map(dividers.map(d => [d.insertBeforeIndex, d]));
  const chunks: { first: number; end: number; elements: React.ReactElement[] }[] = [];
  let rowStart = 0;

  projects.forEach((project, index) => {
    const divider = dividerByIndex.get(index);
    if (divider) rowStart = index;
    let chunk = chunks.at(-1);
    const startsRow = (index - rowStart) % columns === 0;
    if (!chunk || (mobile && startsRow && index - chunk.first >= CHUNK_SIZE)) {
      chunk = { first: index, end: index, elements: [] };
      chunks.push(chunk);
    }
    if (divider) {
      chunk.elements.push(
        <div key={`divider-${divider.label}`} className={dividerClassName}>
          {divider.label}
        </div>
      );
    }
    chunk.elements.push(renderProject(project));
    chunk.end = index;
  });

  return chunks.map(({ first, end, elements }) => {
    const content = (
      <div key={first} className={className} style={style}>
        {elements}
      </div>
    );
    if (!mobile) return content;
    return (
      <Chunk
        key={first}
        id={[
          layoutKey,
          window.innerWidth,
          projects[first].id,
          projects[end].id,
          elements.length,
        ].join()}
        isLongList={projects.length > FIRST_PAGE_SIZE}
      >
        {content}
      </Chunk>
    );
  });
}
