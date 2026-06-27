import { useEffect, useRef, useState } from "react";
import cytoscape from "cytoscape";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api.ts";
import { Spinner } from "./ui/primitives.tsx";

const COLORS = {
  root: "#d97706", // amber
  installed: "#64748b", // slate
  missing: "#cbd5e1",
  outdated: "#f59e0b",
  edge: "#94a3b8",
};

/** Interactive 1-hop dependency neighborhood. Click a node to re-center. */
export function DependencyGraph({ rootId }: { rootId: string }) {
  const [focus, setFocus] = useState(rootId);
  const containerRef = useRef<HTMLDivElement>(null);
  const { data, isLoading } = useQuery({
    queryKey: ["graph", focus],
    queryFn: () => api.packageGraph(focus),
  });

  useEffect(() => setFocus(rootId), [rootId]);

  useEffect(() => {
    if (!containerRef.current || !data) return;
    const cy = cytoscape({
      container: containerRef.current,
      elements: [
        ...data.nodes.map((n) => ({
          data: { id: n.id, label: n.id, kind: n.isRoot ? "root" : n.outdated ? "outdated" : n.installed ? "installed" : "missing" },
        })),
        ...data.edges.map((e) => ({ data: { id: `${e.source}->${e.target}`, source: e.source, target: e.target } })),
      ],
      style: [
        {
          selector: "node",
          style: {
            label: "data(label)",
            "font-size": 11,
            color: "#e5e7eb",
            "text-valign": "center",
            "text-halign": "center",
            "text-outline-width": 2,
            "text-outline-color": "#1e293b",
            width: 26,
            height: 26,
            "background-color": (ele: cytoscape.NodeSingular) => {
              const k = ele.data("kind");
              return k === "root" ? COLORS.root : k === "outdated" ? COLORS.outdated : k === "missing" ? COLORS.missing : COLORS.installed;
            },
          },
        },
        { selector: 'node[kind="root"]', style: { width: 40, height: 40, "font-size": 13, "font-weight": "bold" } },
        {
          selector: "edge",
          style: {
            width: 1.5,
            "line-color": COLORS.edge,
            "target-arrow-color": COLORS.edge,
            "target-arrow-shape": "triangle",
            "curve-style": "bezier",
            "arrow-scale": 0.8,
          },
        },
      ],
      layout: { name: "concentric", concentric: (n: cytoscape.NodeSingular) => (n.data("kind") === "root" ? 10 : 1), levelWidth: () => 1, minNodeSpacing: 40 },
      minZoom: 0.3,
      maxZoom: 2.5,
    });
    cy.on("tap", "node", (evt) => {
      const id = evt.target.id();
      if (id !== focus) setFocus(id);
    });
    cy.fit(undefined, 30);
    return () => cy.destroy();
  }, [data, focus]);

  return (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <span className="flex items-center gap-1"><Dot c={COLORS.root} /> focus</span>
        <span className="flex items-center gap-1"><Dot c={COLORS.installed} /> installed</span>
        <span className="flex items-center gap-1"><Dot c={COLORS.outdated} /> outdated</span>
        <span className="ml-auto">↑ depends on focus · focus depends on ↓ · click to re-center</span>
      </div>
      <div className="relative flex-1 overflow-hidden rounded-md border bg-[#0f172a]">
        {isLoading && (
          <div className="absolute inset-0 grid place-items-center">
            <Spinner className="text-white" />
          </div>
        )}
        <div ref={containerRef} className="h-full w-full" />
      </div>
    </div>
  );
}

function Dot({ c }: { c: string }) {
  return <span className="inline-block size-2.5 rounded-full" style={{ background: c }} />;
}
