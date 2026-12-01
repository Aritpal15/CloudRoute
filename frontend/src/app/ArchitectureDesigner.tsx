"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  addEdge, Background, BackgroundVariant, Controls, Handle, MarkerType, MiniMap,
  Position, ReactFlow, ReactFlowProvider, useEdgesState, useNodesState, useReactFlow,
  type Connection, type Edge, type Node, type NodeProps, type NodeTypes,
} from "@xyflow/react";
import styles from "./ArchitectureDesigner.module.css";

type ServiceKind = "entry" | "compute" | "database" | "storage" | "network" | "security" | "operations";
type ArchitectureNodeData = { kind: ServiceKind; label: string; role: string; rationale: string };
type ArchitectureNode = Node<ArchitectureNodeData, "architecture">;
type Graph = { nodes: ArchitectureNode[]; edges: Edge[] };
export type Architecture = { existing: Graph; target: Graph };
type CatalogItem = { id: string; kind: ServiceKind; label: string; role: string; rationale: string };

const existingCatalog: CatalogItem[] = [
  { id: "users", kind: "entry", label: "Application users", role: "Entry point", rationale: "Represents the people or clients that make requests to the application." },
  { id: "app", kind: "compute", label: "Application service", role: "Compute", rationale: "Runs application code and handles business logic." },
  { id: "relational-db", kind: "database", label: "Relational database", role: "Database", rationale: "Stores structured application records and transactions." },
  { id: "object-storage", kind: "storage", label: "Object storage", role: "Storage", rationale: "Stores uploaded files, assets, or durable objects." },
  { id: "network", kind: "network", label: "Network boundary", role: "Networking", rationale: "Marks a network boundary, routing layer, or private connection." },
  { id: "identity", kind: "security", label: "Identity and access", role: "Security", rationale: "Represents identity, secrets, encryption, or access controls." },
  { id: "monitoring", kind: "operations", label: "Monitoring and logs", role: "Operations", rationale: "Collects logs, metrics, traces, and operational alerts." },
];

const targetCatalog: CatalogItem[] = [
  { id: "cloudfront", kind: "entry", label: "Amazon CloudFront", role: "Edge delivery", rationale: "A content delivery network for distributing web content. Confirm origin behavior, cache rules, and dynamic route needs." },
  { id: "api-gateway", kind: "entry", label: "Amazon API Gateway", role: "API entry", rationale: "A managed front door for APIs. Confirm authentication, request limits, and protocol requirements." },
  { id: "lambda", kind: "compute", label: "AWS Lambda", role: "Function compute", rationale: "Runs code in response to events or requests. Validate runtime limits, execution duration, and traffic pattern." },
  { id: "fargate", kind: "compute", label: "Amazon ECS on AWS Fargate", role: "Container compute", rationale: "Runs containers without managing the underlying servers. Validate task sizing, networking, and persistent storage needs." },
  { id: "rds", kind: "database", label: "Amazon RDS / Aurora", role: "Relational database", rationale: "Managed relational database options. Verify engine, version, extensions, availability, and migration downtime." },
  { id: "dynamodb", kind: "database", label: "Amazon DynamoDB", role: "Key-value database", rationale: "Managed key-value and document database. Confirm access patterns and data-model fit before choosing it." },
  { id: "s3", kind: "storage", label: "Amazon S3", role: "Object storage", rationale: "Object storage for files and application assets. Set access, lifecycle, encryption, and retention requirements." },
  { id: "vpc", kind: "network", label: "Amazon VPC", role: "Network boundary", rationale: "A logically isolated network for AWS resources. Plan subnets, routes, ingress, and egress deliberately." },
  { id: "iam", kind: "security", label: "AWS IAM", role: "Identity and access", rationale: "Controls identities and permissions to AWS resources. Use scoped roles and validate each service trust relationship." },
  { id: "cloudwatch", kind: "operations", label: "Amazon CloudWatch", role: "Monitoring and logs", rationale: "Collects operational metrics, logs, and alarms. Decide retention, signals, and alert ownership." },
];
const catalog = [...existingCatalog, ...targetCatalog];

function emptyGraph(): Graph { return { nodes: [], edges: [] }; }
function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === "object" && !Array.isArray(value));
}

function normalizeGraph(value: unknown): Graph {
  if (!isRecord(value)) return emptyGraph();
  const candidateNodes = Array.isArray(value.nodes) ? value.nodes : [];
  const nodes: ArchitectureNode[] = candidateNodes.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.id !== "string" || !isRecord(entry.position) || !isRecord(entry.data)) return [];
    const x = entry.position.x;
    const y = entry.position.y;
    if (typeof x !== "number" || !Number.isFinite(x) || typeof y !== "number" || !Number.isFinite(y)) return [];
    const data = entry.data;
    const kind = catalog.some((item) => item.kind === data.kind) ? data.kind as ServiceKind : "compute";
    return [{
      id: entry.id.slice(0, 120), type: "architecture", position: { x, y },
      data: {
        kind,
        label: typeof data.label === "string" ? data.label.slice(0, 120) : "Architecture component",
        role: typeof data.role === "string" ? data.role.slice(0, 80) : "Component",
        rationale: typeof data.rationale === "string" ? data.rationale.slice(0, 500) : "",
      },
    }];
  });
  const nodeIds = new Set(nodes.map((node) => node.id));
  const candidateEdges = Array.isArray(value.edges) ? value.edges : [];
  const edges: Edge[] = candidateEdges.flatMap((entry) => {
    if (!isRecord(entry) || typeof entry.id !== "string" || typeof entry.source !== "string" || typeof entry.target !== "string") return [];
    if (!nodeIds.has(entry.source) || !nodeIds.has(entry.target) || entry.source === entry.target) return [];
    return [{
      id: entry.id.slice(0, 120), source: entry.source, target: entry.target, type: "smoothstep",
      label: typeof entry.label === "string" ? entry.label.slice(0, 80) : "",
      markerEnd: { type: MarkerType.ArrowClosed, color: "#c67b69" },
      style: { stroke: "#c67b69", strokeWidth: 1.6 },
    }];
  });
  return { nodes, edges };
}

function normalizeArchitecture(value: unknown): Architecture {
  const record = isRecord(value) ? value : {};
  return { existing: normalizeGraph(record.existing), target: normalizeGraph(record.target) };
}

function ArchitectureNodeCard({ data, selected }: NodeProps<ArchitectureNode>) {
  const glyph: Record<ServiceKind, string> = { entry: "↗", compute: "◈", database: "▤", storage: "▧", network: "⌗", security: "◇", operations: "⌁" };
  return (
    <div className={[styles.nodeCard, styles["kind_" + data.kind], selected ? styles.nodeSelected : ""].join(" ")}>
      <Handle type="target" position={Position.Left} className={styles.handle} aria-label="Incoming connection" />
      <div className={styles.nodeTopline}><span className={styles.nodeGlyph} aria-hidden="true">{glyph[data.kind]}</span><span>{data.role}</span></div>
      <strong>{data.label}</strong><span className={styles.nodeHint}>Select to inspect</span>
      <Handle type="source" position={Position.Right} className={styles.handle} aria-label="Outgoing connection" />
    </div>
  );
}

const nodeTypes: NodeTypes = { architecture: ArchitectureNodeCard };

export default function ArchitectureDesigner({
  projectId, projectName, value, onSave,
}: {
  projectId: string;
  projectName: string;
  value: unknown;
  onSave: (projectId: string, architecture: Architecture) => void;
}) {
  const architecture = useMemo(() => normalizeArchitecture(value), [value]);
  const [mode, setMode] = useState<"existing" | "target">("existing");

  return (
    <section className={styles.workspace} aria-label="Architecture designer">
      <div className={styles.workspaceHeading}>
        <div><span className={styles.overline}>DESIGN WORKBENCH / {projectName.toUpperCase()}</span><h2>Two states. One migration path.</h2><p>Map today’s system, then shape a target. Drag a component to move it; connect the handles to show data flow.</p></div>
        <span className={styles.localMark}><i /> SAVED IN THIS BROWSER</span>
      </div>
      <div className={styles.stateTabs} role="tablist" aria-label="Architecture state">
        <button type="button" role="tab" aria-selected={mode === "existing"} className={mode === "existing" ? styles.tabActive : ""} onClick={() => setMode("existing")}><span>01</span> Current system</button>
        <span className={styles.stateArrow} aria-hidden="true">→</span>
        <button type="button" role="tab" aria-selected={mode === "target"} className={mode === "target" ? styles.tabActive : ""} onClick={() => setMode("target")}><span>02</span> AWS target</button>
      </div>
      <GraphWorkspace
        key={projectId + "-" + mode}
        mode={mode}
        initialGraph={architecture[mode]}
        projectId={projectId}
        projectName={projectName}
        otherGraph={architecture[mode === "existing" ? "target" : "existing"]}
        onSave={onSave}
      />
    </section>
  );
}

function GraphWorkspace(props: {
  mode: "existing" | "target";
  initialGraph: Graph;
  otherGraph: Graph;
  projectId: string;
  projectName: string;
  onSave: (projectId: string, architecture: Architecture) => void;
}) {
  return <ReactFlowProvider><GraphEditor {...props} /></ReactFlowProvider>;
}

function GraphEditor({
  mode, initialGraph, otherGraph, projectId, projectName, onSave,
}: {
  mode: "existing" | "target";
  initialGraph: Graph;
  otherGraph: Graph;
  projectId: string;
  projectName: string;
  onSave: (projectId: string, architecture: Architecture) => void;
}) {
  const [nodes, setNodes, onNodesChange] = useNodesState<ArchitectureNode>(initialGraph.nodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>(initialGraph.edges);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const flowElement = useRef<HTMLDivElement>(null);
  const { screenToFlowPosition } = useReactFlow<ArchitectureNode, Edge>();
  const saveRef = useRef(onSave);
  const otherGraphRef = useRef(otherGraph);
  saveRef.current = onSave;
  otherGraphRef.current = otherGraph;
  const selectedNode = nodes.find((node) => node.id === selectedNodeId) ?? null;
  const selectedEdge = edges.find((edge) => edge.id === selectedEdgeId) ?? null;
  const currentLabel = mode === "existing" ? "CURRENT SYSTEM" : "AWS TARGET";
  const modeCatalog = mode === "existing" ? existingCatalog : targetCatalog;

  useEffect(() => {
    const graph: Graph = {
      nodes: nodes.map((node) => ({ id: node.id, type: "architecture", position: node.position, data: { ...node.data } })),
      edges: edges.map((edge) => ({
        id: edge.id, source: edge.source, target: edge.target, type: "smoothstep",
        label: typeof edge.label === "string" ? edge.label : "",
        markerEnd: { type: MarkerType.ArrowClosed, color: "#c67b69" },
        style: { stroke: "#c67b69", strokeWidth: 1.6 },
      })),
    };
    const architecture = mode === "existing"
      ? { existing: graph, target: otherGraphRef.current }
      : { existing: otherGraphRef.current, target: graph };
    saveRef.current(projectId, architecture);
  }, [edges, mode, nodes, projectId]);

  const handleConnect = useCallback((connection: Connection) => {
    setEdges((current) => addEdge({
      ...connection,
      id: "flow-" + crypto.randomUUID(),
      type: "smoothstep",
      label: "data flow",
      markerEnd: { type: MarkerType.ArrowClosed, color: "#c67b69" },
      style: { stroke: "#c67b69", strokeWidth: 1.6 },
    }, current));
    setNotice("Connection added. Select its label in the inspector to explain the flow.");
  }, [setEdges]);

  function addComponent(item: CatalogItem) {
    const bounds = flowElement.current?.getBoundingClientRect();
    const stagger = (nodes.length % 5) * 32;
    const position = bounds
      ? screenToFlowPosition({ x: bounds.left + bounds.width / 2 - 95 + stagger, y: bounds.top + bounds.height / 2 - 35 + stagger })
      : { x: 90 + stagger, y: 90 + stagger };
    const node: ArchitectureNode = {
      id: "component-" + crypto.randomUUID(),
      type: "architecture",
      position,
      data: { kind: item.kind, label: item.label, role: item.role, rationale: item.rationale },
    };
    setNodes((current) => [...current, node]);
    setSelectedNodeId(node.id);
    setSelectedEdgeId(null);
    setNotice(item.label + " added to " + (mode === "existing" ? "the current system." : "the AWS target."));
  }

  function updateSelectedNode(field: keyof ArchitectureNodeData, value: string) {
    if (!selectedNodeId) return;
    setNodes((current) => current.map((node) => node.id === selectedNodeId
      ? { ...node, data: { ...node.data, [field]: value } }
      : node));
  }

  function updateSelectedEdge(value: string) {
    if (!selectedEdgeId) return;
    setEdges((current) => current.map((edge) => edge.id === selectedEdgeId ? { ...edge, label: value } : edge));
  }

  function deleteSelected() {
    if (selectedNodeId) {
      const removedId = selectedNodeId;
      setNodes((current) => current.filter((node) => node.id !== removedId));
      setEdges((current) => current.filter((edge) => edge.source !== removedId && edge.target !== removedId));
      setSelectedNodeId(null);
      setNotice("Component and its connections removed.");
    } else if (selectedEdgeId) {
      setEdges((current) => current.filter((edge) => edge.id !== selectedEdgeId));
      setSelectedEdgeId(null);
      setNotice("Connection removed.");
    }
  }

  function exportGraph() {
    const payload = {
      schemaVersion: 1,
      project: projectName,
      state: mode,
      exportedAt: new Date().toISOString(),
      nodes: nodes.map((node) => ({ id: node.id, type: node.type, position: node.position, data: node.data })),
      edges: edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target, label: edge.label ?? "" })),
    };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "cloudroute";
    link.download = slug + "-" + mode + "-architecture.json";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000);
    setNotice(currentLabel.toLowerCase() + " diagram exported as JSON.");
  }

  const glyph: Record<ServiceKind, string> = { entry: "↗", compute: "◈", database: "▤", storage: "▧", network: "⌗", security: "◇", operations: "⌁" };
  const nodeColor = (node: Node) => ({ entry: "#e39863", compute: "#d75d69", database: "#da8a59", storage: "#dfb66b", network: "#8da9a0", security: "#d07684", operations: "#ab91a9" } as Record<string, string>)[String((node.data as ArchitectureNodeData).kind)] ?? "#bd9a86";

  return (
    <div className={styles.workbench}>
      <aside className={styles.catalog} aria-label="Component library">
        <div className={styles.sideHeading}><span>COMPONENT LIBRARY</span><small>{nodes.length} on canvas</small></div>
        <p className={styles.sideIntro}>Add a building block, then connect it to show how information moves.</p>
        <div className={styles.catalogList}>
          {modeCatalog.map((item) => <button key={item.id} type="button" className={styles.catalogItem} onClick={() => addComponent(item)}><span className={[styles.catalogGlyph, styles["kind_" + item.kind]].join(" ")}>{glyph[item.kind]}</span><span><b>{item.label}</b><small>{item.role}</small></span><i aria-hidden="true">+</i></button>)}
        </div>
        <div className={styles.paletteNote}><span className={styles.noteGlyph}>i</span><span>{mode === "existing" ? "Use these blocks to describe the system you have. Rename them to match your actual services." : "Compare candidate AWS building blocks. Validate service and regional fit before treating a target as final."}</span></div>
      </aside>

      <div className={styles.diagramColumn}>
        <div className={styles.canvasToolbar}><div><span className={styles.statusDot} />{currentLabel}<small>LOCAL DESIGN</small></div><div className={styles.canvasActions}><button type="button" onClick={exportGraph} aria-label="Export this architecture as JSON">Export JSON</button><button className={styles.resetButton} type="button" disabled={!nodes.length && !edges.length} onClick={() => { setNodes([]); setEdges([]); setSelectedNodeId(null); setSelectedEdgeId(null); setNotice("Canvas cleared."); }}>Clear</button></div></div>
        <div className={styles.flowFrame} ref={flowElement}>
          <ReactFlow
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={onEdgesChange}
            onConnect={handleConnect}
            onNodeClick={(_, node) => { setSelectedNodeId(node.id); setSelectedEdgeId(null); }}
            onEdgeClick={(_, edge) => { setSelectedEdgeId(edge.id); setSelectedNodeId(null); }}
            onPaneClick={() => { setSelectedNodeId(null); setSelectedEdgeId(null); }}
            onNodesDelete={(deleted) => { const ids = new Set(deleted.map((node) => node.id)); setEdges((current) => current.filter((edge) => !ids.has(edge.source) && !ids.has(edge.target))); }}
            deleteKeyCode={null}
            fitView={initialGraph.nodes.length > 0}
            fitViewOptions={{ padding: 0.18 }}
            forceColorMode="dark"
            minZoom={0.25}
            maxZoom={1.5}
            aria-label={currentLabel + " architecture canvas. Drag components to move them and connect node handles."}
          >
            <Background variant={BackgroundVariant.Dots} gap={22} size={1} color="#664842" />
            <Controls showInteractive={false} position="bottom-left" />
            {nodes.length > 2 && <MiniMap position="bottom-right" pannable zoomable nodeColor={nodeColor} />}
            {!nodes.length && <div className={styles.canvasPrompt}><span>01 / ADD THE FIRST COMPONENT</span><b>{mode === "existing" ? "What runs your system today?" : "What belongs in the AWS target?"}</b><small>Choose a building block from the library to start mapping.</small></div>}
          </ReactFlow>
        </div>
        <div className={styles.diagramFootnote}><span><i /> DRAG TO REPOSITION</span><span><i /> CONNECT HANDLE TO HANDLE</span><span><i /> SCROLL TO ZOOM</span></div>
        {notice && <p className={styles.ariaNotice} role="status" aria-live="polite">{notice}</p>}
      </div>

      <aside className={styles.inspector} aria-label="Component inspector">
        <div className={styles.sideHeading}><span>{selectedEdge ? "CONNECTION INSPECTOR" : "COMPONENT INSPECTOR"}</span><small>{selectedNode || selectedEdge ? "SELECTED" : "READY"}</small></div>
        {selectedNode ? <div className={styles.inspectorBody}>
          <p className={styles.inspectorKicker}>{selectedNode.data.role.toUpperCase()}</p>
          <label>Component name<input maxLength={120} value={selectedNode.data.label} onChange={(event) => updateSelectedNode("label", event.target.value)} /></label>
          <label>Category<select value={selectedNode.data.kind} onChange={(event) => {
            const kind = event.target.value as ServiceKind;
            const items = mode === "existing" ? existingCatalog : targetCatalog;
            const item = items.find((entry) => entry.kind === kind);
            if (item) { updateSelectedNode("kind", item.kind); updateSelectedNode("role", item.role); }
          }}>{Array.from(new Set(modeCatalog.map((item) => item.kind))).map((kind) => <option key={kind} value={kind}>{modeCatalog.find((item) => item.kind === kind)?.role}</option>)}</select></label>
          <label>Role<input maxLength={80} value={selectedNode.data.role} onChange={(event) => updateSelectedNode("role", event.target.value)} /></label>
          <label>Why it belongs<textarea maxLength={500} rows={4} value={selectedNode.data.rationale} onChange={(event) => updateSelectedNode("rationale", event.target.value)} placeholder="Explain its purpose or the assumption to validate." /></label>
          <p className={styles.inspectorHint}>This note stays with the component and can be exported with the diagram.</p>
          <button className={styles.dangerAction} type="button" onClick={deleteSelected}>Remove component</button>
        </div> : selectedEdge ? <div className={styles.inspectorBody}>
          <p className={styles.inspectorKicker}>DATA FLOW</p>
          <label>Connection label<input maxLength={80} value={typeof selectedEdge.label === "string" ? selectedEdge.label : ""} onChange={(event) => updateSelectedEdge(event.target.value)} placeholder="e.g. reads and writes" /></label>
          <p className={styles.inspectorHint}>Explain what moves between these components. Keep protocol and security details for the final design review.</p>
          <button className={styles.dangerAction} type="button" onClick={deleteSelected}>Remove connection</button>
        </div> : <div className={styles.inspectorEmpty}><span>↖</span><b>Select a component<br />or connection</b><p>Inspect the role, add a reason, or clarify what data flows between components.</p></div>}
        <div className={styles.inspectorLegend}><span><i className={styles.legendCurrent} /> Current system</span><span><i className={styles.legendTarget} /> AWS target</span></div>
      </aside>
    </div>
  );
}
