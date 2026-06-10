import { createContext, useContext, useState, useCallback, useRef, type ReactNode } from 'react';
import { parse, extract, ingest } from '../api';

type Phase = 'idle' | 'parsing' | 'extracting' | 'ingesting' | 'done' | 'error';

interface UploadResult {
  documentId: string;
  entities: number;
  relations: number;
  nodes: number;
  rels: number;
}

interface BatchItem {
  fileName: string;
  success: boolean;
  entities: number;
  relations: number;
  nodes: number;
  rels: number;
  error?: string;
}

interface UploadState {
  phase: Phase;
  fileName: string;
  errorMsg: string;
  result: UploadResult | null;
  batchMode: boolean;
  batchFiles: string[];
  batchIndex: number;
  batchResults: BatchItem[];
}

interface UploadContextType extends UploadState {
  startUpload: (file: File) => Promise<void>;
  startBatch: (files: File[]) => Promise<void>;
  reset: () => void;
}

const UploadContext = createContext<UploadContextType | null>(null);

const INITIAL: UploadState = {
  phase: 'idle', fileName: '', errorMsg: '', result: null,
  batchMode: false, batchFiles: [], batchIndex: 0, batchResults: [],
};

async function processFile(file: File): Promise<BatchItem> {
  const parseRes = await parse(file);
  const extractRes = await extract(parseRes.data.markdown_text);
  const ingestRes = await ingest(extractRes.data.extractions, '', file.name);
  return {
    fileName: file.name,
    success: true,
    entities: extractRes.data.stats.entity_count.Device + extractRes.data.stats.entity_count.Fault + extractRes.data.stats.entity_count.Solution,
    relations: extractRes.data.stats.relation_count.has_fault + extractRes.data.stats.relation_count.solved_by,
    nodes: ingestRes.data.nodes_created.total,
    rels: ingestRes.data.relations_created.total,
  };
}

export function UploadProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<UploadState>(INITIAL);
  const abortRef = useRef(false);

  const startUpload = useCallback(async (file: File) => {
    abortRef.current = false;
    setState({ ...INITIAL, phase: 'parsing', fileName: file.name });
    try {
      const parseRes = await parse(file);
      if (abortRef.current) return;

      setState(prev => ({ ...prev, phase: 'extracting' }));
      const extractRes = await extract(parseRes.data.markdown_text);
      if (abortRef.current) return;

      setState(prev => ({ ...prev, phase: 'ingesting' }));
      const ingestRes = await ingest(extractRes.data.extractions, '', file.name);
      if (abortRef.current) return;

      setState(prev => ({
        ...prev,
        phase: 'done',
        result: {
          documentId: ingestRes.data.document_id,
          entities: extractRes.data.stats.entity_count.Device + extractRes.data.stats.entity_count.Fault + extractRes.data.stats.entity_count.Solution,
          relations: extractRes.data.stats.relation_count.has_fault + extractRes.data.stats.relation_count.solved_by,
          nodes: ingestRes.data.nodes_created.total,
          rels: ingestRes.data.relations_created.total,
        },
      }));
    } catch (e: unknown) {
      setState(prev => ({
        ...prev,
        phase: 'error',
        errorMsg: e instanceof Error ? e.message : '处理失败',
      }));
    }
  }, []);

  const startBatch = useCallback(async (files: File[]) => {
    abortRef.current = false;
    const fileNames = files.map(f => f.name);
    setState({
      ...INITIAL,
      batchMode: true,
      batchFiles: fileNames,
      batchIndex: 0,
      batchResults: [],
      phase: 'parsing',
      fileName: fileNames[0],
    });

    const results: BatchItem[] = [];

    for (let i = 0; i < files.length; i++) {
      if (abortRef.current) break;

      setState(prev => ({
        ...prev,
        batchIndex: i,
        phase: 'parsing',
        fileName: fileNames[i],
      }));

      try {
        const item = await processFile(files[i]);
        results.push(item);
        setState(prev => ({
          ...prev,
          batchResults: [...results],
        }));
      } catch (e: unknown) {
        results.push({
          fileName: fileNames[i],
          success: false,
          entities: 0, relations: 0, nodes: 0, rels: 0,
          error: e instanceof Error ? e.message : '处理失败',
        });
        setState(prev => ({
          ...prev,
          batchResults: [...results],
        }));
      }
    }

    if (!abortRef.current) {
      setState(prev => ({
        ...prev,
        phase: 'done',
        batchIndex: files.length,
      }));
    }
  }, []);

  const reset = useCallback(() => {
    abortRef.current = true;
    setState(INITIAL);
  }, []);

  return (
    <UploadContext.Provider value={{ ...state, startUpload, startBatch, reset }}>
      {children}
    </UploadContext.Provider>
  );
}

export function useUpload() {
  const ctx = useContext(UploadContext);
  if (!ctx) throw new Error('useUpload must be used within UploadProvider');
  return ctx;
}
