// Graph RAG API client — all endpoints under /api/v1

const BASE = '/api/v1';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...init?.headers },
    ...init,
  });
  const json = await res.json();
  if (!res.ok) {
    const msg = json?.error?.message ?? `${res.status} ${res.statusText}`;
    throw new Error(msg);
  }
  return json;
}

// ── Types ──

export interface HealthResponse {
  success: true;
  data: {
    status: string;
    checks: { neo4j: string; llm: string; mineru: string };
    version: string;
  };
}

export interface ParseResponse {
  success: true;
  data: {
    file_name: string;
    markdown_text: string;
    page_count: number;
    parse_time_ms: number;
  };
}

export interface Extraction {
  extraction_class: string;
  extraction_text: string;
  attributes: Record<string, string>;
}

export interface ExtractResponse {
  success: true;
  data: {
    document_id: string;
    extractions: Extraction[];
    stats: {
      entity_count: Record<string, number>;
      relation_count: Record<string, number>;
      extract_time_ms: number;
    };
  };
}

export interface GraphStatsResponse {
  success: true;
  data: {
    nodes: { device: number; fault: number; solution: number };
    relations: { has_fault: number; solved_by: number };
  };
}

export interface GraphSearchResponse {
  success: true;
  data: {
    nodes: { name: string; type: string; relations: number }[];
  };
}

export interface GraphNodeResponse {
  success: true;
  data: {
    node: { name: string; type: string; properties: Record<string, string> };
    neighbors: { name: string; type: string; relation: string; direction: string }[];
  };
}

export interface IngestResponse {
  success: true;
  data: {
    nodes_created: { device: number; fault: number; solution: number; total: number };
    relations_created: { has_fault: number; solved_by: number; total: number };
    ingest_time_ms: number;
  };
}

export interface ToolCall {
  tool: string;
  args: Record<string, unknown>;
  result: string;
}

export interface QueryResponse {
  success: true;
  data: {
    question: string;
    answer: string;
    tool_calls: ToolCall[];
    query_time_ms: number;
  };
}

export interface PipelineStep {
  status: 'ok' | 'error' | 'skipped';
  time_ms?: number;
  error?: string;
  output_preview?: string;
  entity_count?: number;
  relation_count?: number;
  nodes_created?: number;
  relations_created?: number;
  tool_calls?: { tool: string; args: Record<string, unknown> }[];
}

export interface PipelineResponse {
  success: boolean;
  data: {
    file_name: string;
    pipeline_steps: Record<string, PipelineStep>;
    total_time_ms: number;
    question: string;
    answer: string;
  };
}

// ── API Functions ──

export async function health(): Promise<HealthResponse> {
  return request<HealthResponse>('/health');
}

export async function parse(file: File, backend = 'hybrid-auto-engine'): Promise<ParseResponse> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('backend', backend);
  fd.append('method', 'auto');
  fd.append('lang', 'ch');
  fd.append('make_mode', 'mm_markdown');
  return request<ParseResponse>('/parse', { method: 'POST', headers: {}, body: fd });
}

export async function extract(text: string): Promise<ExtractResponse> {
  return request<ExtractResponse>('/extract', {
    method: 'POST',
    body: JSON.stringify({ text }),
  });
}

export async function ingest(extractions: Extraction[], documentId = ''): Promise<IngestResponse> {
  return request<IngestResponse>('/ingest', {
    method: 'POST',
    body: JSON.stringify({ extractions, document_id: documentId }),
  });
}

export async function query(question: string): Promise<QueryResponse> {
  return request<QueryResponse>('/query', {
    method: 'POST',
    body: JSON.stringify({ question }),
  });
}

export async function graphStats(): Promise<GraphStatsResponse> {
  return request<GraphStatsResponse>('/graph/stats');
}

export async function graphSearch(q: string): Promise<GraphSearchResponse> {
  return request<GraphSearchResponse>(`/graph/search?q=${encodeURIComponent(q)}`);
}

export async function graphNode(name: string): Promise<GraphNodeResponse> {
  return request<GraphNodeResponse>(`/graph/node?name=${encodeURIComponent(name)}`);
}

export async function pipeline(file: File, question: string): Promise<PipelineResponse> {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('question', question);
  fd.append('method', 'auto');
  return request<PipelineResponse>('/pipeline', { method: 'POST', headers: {}, body: fd });
}
