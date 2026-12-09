/** Placeholder: replaced by the real Child panel. */
export function ChildPanel({ childId, onClose }: { childId: string; onClose: () => void }) {
  return <div role="dialog" aria-label="Child" data-child={childId}><button onClick={onClose}>Close</button></div>;
}
