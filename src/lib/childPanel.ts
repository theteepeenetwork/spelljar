// The Child panel opens from any name, on any screen: it is a `?child=<id>`
// search parameter, so Back closes it and the link can be shared.
import { useCallback } from "react";
import { useSearchParams } from "react-router-dom";

export function useChildPanel(): { childId: string | null; open: (childId: string) => void; close: () => void; hrefFor: (childId: string) => string } {
  const [params, setParams] = useSearchParams();
  const open = useCallback((childId: string) => setParams((p) => { const n = new URLSearchParams(p); n.set("child", childId); return n; }), [setParams]);
  const close = useCallback(() => setParams((p) => { const n = new URLSearchParams(p); n.delete("child"); return n; }, { replace: true }), [setParams]);
  const hrefFor = useCallback((childId: string) => { const n = new URLSearchParams(params); n.set("child", childId); return `?${n.toString()}`; }, [params]);
  return { childId: params.get("child"), open, close, hrefFor };
}
