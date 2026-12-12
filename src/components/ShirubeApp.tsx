'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DeckItem, PaperReference, ShirubeDocument } from '@/types/shirube';
import {
  DEMO_CALCULUS_ID,
  DEMO_SPECTRAL_EN_ID,
  DEMO_TRANSFORMER_EN_ID,
  createDemoCalculusDocument,
  createDemoLinearAlgebraDocument,
  createDemoSpectralTheoremEnDocument,
  createDemoTransformerReadingEnDocument,
  createEmptyDocument,
} from '@/lib/demo';
import {
  importDocumentFromDataTransfer,
  importDocumentFromDirectoryFiles,
  importDocumentFromSingleMarkdown,
  importDocumentFromZip,
} from '@/lib/documentCodec';
import {
  DEFAULT_ACCOUNT_STATE,
  estimateDocumentsBytes,
  loadAccountState,
  saveAccountState,
  type CloudAccountState,
} from '@/lib/cloudAccount';
import {
  getDefaultFeatureConfig,
  getFeatureConfig,
  type ShirubeFeatureConfig,
} from '@/lib/features';
import {
  computeDirectoryFingerprint,
  queryDirectoryPermission,
  readDocumentFromDirectoryHandle,
  requestDirectoryPermission,
  writeDocumentToDirectoryHandle,
  type FsDirectoryHandleLike,
} from '@/lib/fsSync';
import { loadDocumentFromGitHub, parseGitHubInput } from '@/lib/githubLoader';
import {
  deleteDirectoryBinding,
  deleteDocument,
  getDirectoryBinding,
  listDirectoryBindings,
  listDocuments,
  saveDirectoryBinding,
  saveDocument,
  type DirectoryBindingRecord,
} from '@/lib/storage';
import { generateWorkspaceId } from '@/lib/slug';
import { cloneDeckWithFreshIds } from '@/lib/tree';
import { SHIRUBE_SCHEMA_VERSION } from '@/lib/version';
import LauncherView from './LauncherView';
import CitationsModal from './CitationsModal';
import DocumentEditorView from './DocumentEditorView';
import type { ReferencePdfTarget } from './PaperReaderPane';
import type { LiveSyncState } from './AgentBridgeModal';
import ExternalSyncModal from './ExternalSyncModal';
import SupportModal from './SupportModal';
import SupportPlanModal from './SupportPlanModal';

interface LaunchFileHandleLike {
  getFile: () => Promise<File>;
}

interface LaunchParamsLike {
  files?: LaunchFileHandleLike[];
}

interface LaunchQueueWindow extends Window {
  launchQueue?: {
    setConsumer: (
      consumer: (launchParams: LaunchParamsLike) => void | Promise<void>
    ) => void;
  };
}

function createSampleCopy(demoId: string): ShirubeDocument {
  const base =
    demoId === DEMO_CALCULUS_ID
      ? createDemoCalculusDocument()
      : demoId === DEMO_SPECTRAL_EN_ID
        ? createDemoSpectralTheoremEnDocument()
        : demoId === DEMO_TRANSFORMER_EN_ID
          ? createDemoTransformerReadingEnDocument()
          : createDemoLinearAlgebraDocument();
  return {
    ...base,
    id: generateWorkspaceId(),
    isDemo: false,
    updatedAt: new Date().toISOString(),
  };
}

export default function ShirubeApp() {
  const [documents, setDocuments] = useState<ShirubeDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeDoc, setActiveDoc] = useState<ShirubeDocument | null>(null);
  const [initialEditorMode, setInitialEditorMode] = useState<'normal' | 'scratchpad'>('normal');
  const [initialReferencePdf, setInitialReferencePdf] = useState<ReferencePdfTarget | null>(null);
  const [showLauncherPaperModal, setShowLauncherPaperModal] = useState(false);
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');

  // Linked local folder handle (File System Access API) for auto-save & bidirectional live sync
  const [linkedDirHandle, setLinkedDirHandle] =
    useState<FsDirectoryHandleLike | null>(null);
  const [dirBindings, setDirBindings] = useState<
    Record<string, DirectoryBindingRecord>
  >({});
  const [liveSync, setLiveSync] = useState<LiveSyncState>({
    enabled: false,
    lastSyncAt: null,
    lastDirection: null,
    error: null,
  });
  const [showExternalSyncModal, setShowExternalSyncModal] = useState(false);

  // Feature flags & independent modals
  const [featureConfig, setFeatureConfig] = useState<ShirubeFeatureConfig>(
    getDefaultFeatureConfig
  );
  const [account, setAccount] = useState<CloudAccountState>(DEFAULT_ACCOUNT_STATE);
  const [showPlanModal, setShowPlanModal] = useState(false);
  const [showSupportModal, setShowSupportModal] = useState(false);
  const [remoteLoadBanner, setRemoteLoadBanner] = useState<string | null>(null);

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const linkedDirRef = useRef<FsDirectoryHandleLike | null>(null);
  const liveSyncEnabledRef = useRef(false);
  const activeDocRef = useRef<ShirubeDocument | null>(null);
  const lastFingerprintRef = useRef<string | null>(null);
  const isSyncingRef = useRef(false);

  linkedDirRef.current = linkedDirHandle;
  liveSyncEnabledRef.current = liveSync.enabled;
  activeDocRef.current = activeDoc;

  const refreshDocuments = useCallback(async () => {
    const withTimeout = <T,>(promise: Promise<T>, fallback: T, ms = 2500): Promise<T> =>
      Promise.race([
        promise.catch(() => fallback),
        new Promise<T>((resolve) => setTimeout(() => resolve(fallback), ms)),
      ]);

    try {
      const [list, bindings] = await Promise.all([
        withTimeout(listDocuments(), [] as ShirubeDocument[]),
        withTimeout(
          listDirectoryBindings(),
          {} as Record<string, DirectoryBindingRecord>
        ),
      ]);
      setDocuments(list);
      setDirBindings(bindings);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setFeatureConfig(getFeatureConfig());
    setAccount(loadAccountState());
    void refreshDocuments();

    // Auto-load from public GitHub share URL: ?repo=owner/repo&path=...&branch=...
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      const repoParam = params.get('repo');
      if (repoParam) {
        const branchParam = params.get('branch') ?? undefined;
        const pathParam = params.get('path') ?? undefined;
        setRemoteLoadBanner(`GitHub (${repoParam}) から文書を読み込んでいます...`);
        try {
          const target = parseGitHubInput(repoParam, branchParam, pathParam);
          void loadDocumentFromGitHub(target)
            .then(async (doc) => {
              await saveDocument(doc);
              setActiveDoc(doc);
              setRemoteLoadBanner(null);
              void refreshDocuments();
            })
            .catch((err) => {
              setRemoteLoadBanner(
                err instanceof Error
                  ? `GitHub 読み込みエラー: ${err.message}`
                  : 'GitHub からの読み込みに失敗しました。'
              );
            });
        } catch (err) {
          setRemoteLoadBanner(
            err instanceof Error ? err.message : '無効なリポジトリ指定です。'
          );
        }
      }
      // Register minimal Service Worker for PWA installability & OS .shirube file association
      if ('serviceWorker' in navigator) {
        void navigator.serviceWorker.register('/sw.js').catch(() => {
          // Ignore SW registration failures (e.g. non-secure origins or private browsing)
        });
      }

      // PWA File Handling API: open double-clicked .shirube files directly
      const launchWin = window as LaunchQueueWindow;
      if (launchWin.launchQueue?.setConsumer) {
        launchWin.launchQueue.setConsumer(async (launchParams) => {
          const handles = launchParams.files ?? [];
          if (handles.length === 0) return;

          setRemoteLoadBanner('.shirube ファイルを読み込んでいます...');
          try {
            let lastDoc: ShirubeDocument | null = null;
            for (const handle of handles) {
              const file = await handle.getFile();
              const lower = file.name.toLowerCase();
              const imported =
                lower.endsWith('.shirube') ||
                lower.endsWith('.zip') ||
                file.type.includes('zip')
                  ? await importDocumentFromZip(file)
                  : importDocumentFromSingleMarkdown(
                      await file.text(),
                      file.name.replace(/\.(md|markdown)$/i, '').trim() ||
                        '読み込んだ文書'
                    );
              await saveDocument(imported);
              lastDoc = imported;
            }
            if (lastDoc) {
              setLinkedDirHandle(null);
              setActiveDoc(lastDoc);
              void refreshDocuments();
            }
            setRemoteLoadBanner(null);
          } catch (err) {
            setRemoteLoadBanner(
              err instanceof Error
                ? `.shirube 読み込みエラー: ${err.message}`
                : '.shirube ファイルの読み込みに失敗しました。'
            );
          }
        });
      }
    }
  }, [refreshDocuments]);

  const usedBytes = useMemo(() => estimateDocumentsBytes(documents), [documents]);

  const handleUpdateAccount = useCallback((next: CloudAccountState) => {
    setAccount(next);
    saveAccountState(next);
  }, []);

  const pushDocToLinkedDir = useCallback(
    async (doc: ShirubeDocument, dir: FsDirectoryHandleLike) => {
      if (isSyncingRef.current) return;
      isSyncingRef.current = true;
      try {
        await writeDocumentToDirectoryHandle(dir, doc);
        lastFingerprintRef.current = await computeDirectoryFingerprint(dir);
        setLiveSync((prev) => ({
          ...prev,
          lastSyncAt: new Date().toISOString(),
          lastDirection: 'push',
          error: null,
        }));
      } catch (err) {
        setLiveSync((prev) => ({
          ...prev,
          error:
            err instanceof Error
              ? `フォルダ書き出し失敗: ${err.message}`
              : 'フォルダへの自動書き出しに失敗しました。',
        }));
      } finally {
        isSyncingRef.current = false;
      }
    },
    []
  );

  const pullFromLinkedDir = useCallback(
    async (dir: FsDirectoryHandleLike) => {
      if (isSyncingRef.current) return;
      isSyncingRef.current = true;
      try {
        const reloaded = await readDocumentFromDirectoryHandle(dir);
        const currentId = activeDocRef.current?.id;
        const merged: ShirubeDocument = currentId
          ? { ...reloaded, id: currentId, isDemo: false }
          : reloaded;
        await saveDocument(merged);
        lastFingerprintRef.current = await computeDirectoryFingerprint(dir);
        setActiveDoc(merged);
        setLiveSync((prev) => ({
          ...prev,
          lastSyncAt: new Date().toISOString(),
          lastDirection: 'pull',
          error: null,
        }));
        void refreshDocuments();
      } catch (err) {
        setLiveSync((prev) => ({
          ...prev,
          error:
            err instanceof Error
              ? `フォルダ再読込失敗: ${err.message}`
              : 'フォルダからの自動再読込に失敗しました。',
        }));
      } finally {
        isSyncingRef.current = false;
      }
    },
    [refreshDocuments]
  );

  // Auto-watch linked local directory for external edits by coding agents
  useEffect(() => {
    if (!linkedDirHandle || !liveSync.enabled || !activeDoc) return;

    let cancelled = false;
    const initFingerprint = async () => {
      if (lastFingerprintRef.current === null) {
        try {
          lastFingerprintRef.current = await computeDirectoryFingerprint(linkedDirHandle);
        } catch {
          // ignore initial permission errors
        }
      }
    };
    void initFingerprint();

    const timer = setInterval(() => {
      if (cancelled || isSyncingRef.current) return;
      void computeDirectoryFingerprint(linkedDirHandle)
        .then((fp) => {
          if (cancelled || isSyncingRef.current) return;
          if (lastFingerprintRef.current !== null && fp !== lastFingerprintRef.current) {
            void pullFromLinkedDir(linkedDirHandle);
          } else if (lastFingerprintRef.current === null) {
            lastFingerprintRef.current = fp;
          }
        })
        .catch(() => {
          // ignore transient read errors while agent is writing files
        });
    }, 1500);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [linkedDirHandle, liveSync.enabled, activeDoc?.id, pullFromLinkedDir]);

  // Auto-restore remembered directory binding when opening a document (if permission is already granted)
  useEffect(() => {
    const docId = activeDoc?.id;
    if (!docId || linkedDirRef.current) return;

    let cancelled = false;
    void getDirectoryBinding(docId)
      .then(async (binding) => {
        if (cancelled || !binding) return;
        const perm = await queryDirectoryPermission(binding.handle, 'readwrite');
        if (cancelled) return;
        if (perm === 'granted') {
          setLinkedDirHandle(binding.handle);
          try {
            lastFingerprintRef.current = await computeDirectoryFingerprint(
              binding.handle
            );
          } catch {
            lastFingerprintRef.current = null;
          }
          setLiveSync({
            enabled: binding.liveSyncEnabled,
            lastSyncAt: new Date().toISOString(),
            lastDirection: null,
            error: null,
          });
        }
      })
      .catch(() => {
        // ignore IndexedDB / permission errors
      });

    return () => {
      cancelled = true;
    };
  }, [activeDoc?.id]);

  const schedulePersist = useCallback(
    (doc: ShirubeDocument) => {
      setSaveState('saving');
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        void saveDocument(doc).then(async () => {
          setSaveState('saved');
          // Whenever a directory is linked to this document, treat it as the normal auto-save target
          const dir = linkedDirRef.current;
          if (dir) {
            await pushDocToLinkedDir(doc, dir);
          }
        });
      }, 350);
    },
    [pushDocToLinkedDir]
  );

  const handleLinkDirectory = useCallback(
    async (
      dir: FsDirectoryHandleLike,
      options?: { enableLiveSync?: boolean; loadedDoc?: ShirubeDocument }
    ) => {
      const enableLive = options?.enableLiveSync ?? true;
      setLinkedDirHandle(dir);
      let targetDocId = activeDocRef.current?.id ?? null;

      if (options?.loadedDoc) {
        const currentId = activeDocRef.current?.id;
        const merged: ShirubeDocument = currentId
          ? { ...options.loadedDoc, id: currentId, isDemo: false }
          : options.loadedDoc;
        targetDocId = merged.id;
        await saveDocument(merged);
        setActiveDoc(merged);
      }

      if (targetDocId) {
        const record: DirectoryBindingRecord = {
          docId: targetDocId,
          dirName: dir.name,
          handle: dir,
          liveSyncEnabled: enableLive,
          updatedAt: new Date().toISOString(),
        };
        await saveDirectoryBinding(record).catch(() => {
          // ignore if handle cannot be cloned in this browser
        });
        setDirBindings((prev) => ({ ...prev, [targetDocId!]: record }));
      }

      void refreshDocuments();
      try {
        lastFingerprintRef.current = await computeDirectoryFingerprint(dir);
      } catch {
        lastFingerprintRef.current = null;
      }
      setLiveSync({
        enabled: enableLive,
        lastSyncAt: new Date().toISOString(),
        lastDirection: options?.loadedDoc ? 'pull' : 'push',
        error: null,
      });
    },
    [refreshDocuments]
  );

  const handleUnlinkDirectory = useCallback(() => {
    setLinkedDirHandle(null);
    lastFingerprintRef.current = null;
    setLiveSync({
      enabled: false,
      lastSyncAt: null,
      lastDirection: null,
      error: null,
    });
  }, []);

  const handleReconnectRememberedDir = useCallback(async () => {
    const docId = activeDocRef.current?.id;
    if (!docId) return false;
    const binding = dirBindings[docId] ?? (await getDirectoryBinding(docId));
    if (!binding) return false;

    const granted = await requestDirectoryPermission(binding.handle, 'readwrite');
    if (!granted) {
      setLiveSync((prev) => ({
        ...prev,
        error: `フォルダ「${binding.dirName}」へのアクセス権限が許可されませんでした。`,
      }));
      return false;
    }

    setLinkedDirHandle(binding.handle);
    try {
      lastFingerprintRef.current = await computeDirectoryFingerprint(binding.handle);
    } catch {
      lastFingerprintRef.current = null;
    }
    setLiveSync({
      enabled: binding.liveSyncEnabled,
      lastSyncAt: new Date().toISOString(),
      lastDirection: null,
      error: null,
    });
    return true;
  }, [dirBindings]);

  const handleForgetRememberedDir = useCallback(async () => {
    const docId = activeDocRef.current?.id;
    handleUnlinkDirectory();
    if (!docId) return;
    await deleteDirectoryBinding(docId).catch(() => {
      // ignore
    });
    setDirBindings((prev) => {
      const next = { ...prev };
      delete next[docId];
      return next;
    });
  }, [handleUnlinkDirectory]);

  const handleToggleLiveSync = useCallback((enabled: boolean) => {
    setLiveSync((prev) => ({ ...prev, enabled, error: null }));
    const docId = activeDocRef.current?.id;
    const dir = linkedDirRef.current;
    if (docId && dir) {
      const record: DirectoryBindingRecord = {
        docId,
        dirName: dir.name,
        handle: dir,
        liveSyncEnabled: enabled,
        updatedAt: new Date().toISOString(),
      };
      void saveDirectoryBinding(record).catch(() => {});
      setDirBindings((prev) => ({ ...prev, [docId]: record }));
    }
  }, []);

  const handlePushNow = useCallback(async () => {
    if (!linkedDirRef.current || !activeDocRef.current) return;
    await pushDocToLinkedDir(activeDocRef.current, linkedDirRef.current);
  }, [pushDocToLinkedDir]);

  const handlePullNow = useCallback(async () => {
    if (!linkedDirRef.current) return;
    await pullFromLinkedDir(linkedDirRef.current);
  }, [pullFromLinkedDir]);

  const handleOpenDemo = async (demoId: string) => {
    const freshCopy = createSampleCopy(demoId);
    setLinkedDirHandle(null);
    setActiveDoc(freshCopy);
    setDocuments((prev) => [freshCopy, ...prev.filter((d) => d.id !== freshCopy.id)]);
    void saveDocument(freshCopy).then(() => refreshDocuments());
  };

  const handleCreateDocument = async (
    title: string,
    options?: { startMode?: 'normal' | 'scratchpad' | 'paper' }
  ) => {
    const startMode = options?.startMode ?? 'normal';
    // For paper start, open the paper/PDF picker BEFORE creating any document so
    // failed fetches or cancels never leave empty junk documents in IndexedDB.
    if (startMode === 'paper') {
      setShowLauncherPaperModal(true);
      return;
    }
    const doc = createEmptyDocument(title);
    setInitialEditorMode(startMode === 'scratchpad' ? 'scratchpad' : 'normal');
    setInitialReferencePdf(null);
    setLinkedDirHandle(null);
    setActiveDoc(doc);
    setDocuments((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)]);
    void saveDocument(doc).then(() => refreshDocuments());
  };

  const handleCreateDocumentFromPaper = (
    refs: PaperReference[],
    sidePdf?: ReferencePdfTarget | null
  ) => {
    const primary = refs[0];
    const title = primary?.title || sidePdf?.title || '論文ノート';
    const doc: ShirubeDocument = {
      ...createEmptyDocument(title),
      references: refs,
      scratchpad: primary
        ? `<!-- ${primary.title} | ${primary.authors.join(', ') || '不明'}${primary.year ? ` (${primary.year})` : ''} | [@${primary.citeKey}] -->\n`
        : '',
    };
    const pdfToOpen: ReferencePdfTarget | null =
      sidePdf ??
      (primary?.pdfUrl
        ? {
            title: primary.title,
            url: primary.pdfUrl,
            arxivId: primary.arxivId,
            isObjectUrl: false,
          }
        : null);
    setShowLauncherPaperModal(false);
    setInitialEditorMode('scratchpad');
    setInitialReferencePdf(pdfToOpen);
    setLinkedDirHandle(null);
    setActiveDoc(doc);
    setDocuments((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)]);
    void saveDocument(doc).then(() => refreshDocuments());
  };

  const handleTogglePinDocument = async (source: ShirubeDocument) => {
    const updated: ShirubeDocument = {
      ...source,
      pinned: !source.pinned,
    };
    setDocuments((prev) => prev.map((d) => (d.id === source.id ? updated : d)));
    void saveDocument(updated).then(() => refreshDocuments());
  };

  const handleDuplicateDocument = async (source: ShirubeDocument) => {
    const copy: ShirubeDocument = {
      ...structuredClone(source),
      id: generateWorkspaceId(),
      isDemo: false,
      updatedAt: new Date().toISOString(),
      root: {
        ...structuredClone(source.root),
        title: `${source.root.title}（複製）`,
      },
    };
    await saveDocument(copy);
    void refreshDocuments();
  };

  const handleDeleteDocument = async (id: string) => {
    await deleteDocument(id);
    if (activeDoc?.id === id) {
      setActiveDoc(null);
      setLinkedDirHandle(null);
    }
    void refreshDocuments();
  };

  const persistAndOpenImported = async (
    imported: ShirubeDocument,
    dirHandle: FsDirectoryHandleLike | null = null
  ) => {
    setLinkedDirHandle(dirHandle);
    setActiveDoc(imported);
    setDocuments((prev) => [imported, ...prev.filter((d) => d.id !== imported.id)]);
    void saveDocument(imported).then(() => refreshDocuments());
    if (dirHandle) {
      const record: DirectoryBindingRecord = {
        docId: imported.id,
        dirName: dirHandle.name,
        handle: dirHandle,
        liveSyncEnabled: true,
        updatedAt: new Date().toISOString(),
      };
      await saveDirectoryBinding(record).catch(() => {});
      setDirBindings((prev) => ({ ...prev, [imported.id]: record }));
      try {
        lastFingerprintRef.current = await computeDirectoryFingerprint(dirHandle);
      } catch {
        lastFingerprintRef.current = null;
      }
      setLiveSync({
        enabled: true,
        lastSyncAt: new Date().toISOString(),
        lastDirection: 'pull',
        error: null,
      });
    } else {
      lastFingerprintRef.current = null;
      setLiveSync({
        enabled: false,
        lastSyncAt: null,
        lastDirection: null,
        error: null,
      });
    }
    void refreshDocuments();
  };

  const handleImportFile = async (file: File) => {
    const lower = file.name.toLowerCase();
    const imported =
      lower.endsWith('.shirube') ||
      lower.endsWith('.zip') ||
      file.type.includes('zip')
        ? await importDocumentFromZip(file)
        : importDocumentFromSingleMarkdown(
            await file.text(),
            file.name.replace(/\.(md|markdown)$/i, '').trim() || '読み込んだ文書'
          );
    await persistAndOpenImported(imported, null);
  };

  const handleImportDirectory = async (files: FileList) => {
    const imported = await importDocumentFromDirectoryFiles(files);
    await persistAndOpenImported(imported, null);
  };

  const handleImportDataTransfer = async (dataTransfer: DataTransfer) => {
    const imported = await importDocumentFromDataTransfer(dataTransfer);
    await persistAndOpenImported(imported, null);
  };

  const handleChangeDocument = useCallback(
    (updater: (prev: ShirubeDocument) => ShirubeDocument) => {
      setActiveDoc((prev) => {
        if (!prev) return prev;
        const next = updater(prev);
        schedulePersist(next);
        return next;
      });
    },
    [schedulePersist]
  );

  const handleGoHome = async () => {
    if (saveTimerRef.current && activeDoc) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
      await saveDocument(activeDoc);
      setSaveState('saved');
    }
    setActiveDoc(null);
    setLinkedDirHandle(null);
    void refreshDocuments();
  };

  const handleExtractSubDeck = async (
    subDeck: DeckItem,
    macros: Record<string, string>
  ): Promise<ShirubeDocument> => {
    const standalone: ShirubeDocument = {
      id: generateWorkspaceId(),
      schemaVersion: SHIRUBE_SCHEMA_VERSION,
      isDemo: false,
      updatedAt: new Date().toISOString(),
      macros: { ...macros },
      root: cloneDeckWithFreshIds(subDeck),
    };
    await saveDocument(standalone);
    void refreshDocuments();
    return standalone;
  };

  return (
    <>
      {remoteLoadBanner && (
        <div className="border-b border-[#CFC9BC] bg-[#FAF9F6] px-4 py-2 text-center text-xs text-[#2B4C7E]">
          {remoteLoadBanner}
        </div>
      )}

      {activeDoc ? (
        <DocumentEditorView
          key={activeDoc.id}
          document={activeDoc}
          allDocuments={documents}
          initialFocusMode={initialEditorMode}
          initialReferencePdf={initialReferencePdf}
          saveState={saveState}
          featureConfig={featureConfig}
          account={account}
          linkedDirHandle={linkedDirHandle}
          rememberedDirName={dirBindings[activeDoc.id]?.dirName ?? null}
          liveSync={liveSync}
          onLinkDirectory={handleLinkDirectory}
          onUnlinkDirectory={handleUnlinkDirectory}
          onReconnectRememberedDir={handleReconnectRememberedDir}
          onForgetRememberedDir={handleForgetRememberedDir}
          onToggleLiveSync={handleToggleLiveSync}
          onPushNow={handlePushNow}
          onPullNow={handlePullNow}
          onOpenExternalSync={() => setShowExternalSyncModal(true)}
          onOpenPlanModal={() => setShowPlanModal(true)}
          onChangeDocument={handleChangeDocument}
          onExtractSubDeck={handleExtractSubDeck}
          onOpenDocument={(doc) => {
            handleUnlinkDirectory();
            setActiveDoc(doc);
          }}
          onGoHome={() => void handleGoHome()}
        />
      ) : (
        <LauncherView
          documents={documents}
          dirBindingNames={Object.fromEntries(
            Object.entries(dirBindings).map(([id, b]) => [id, b.dirName])
          )}
          loading={loading}
          featureConfig={featureConfig}
          account={account}
          usedBytes={usedBytes}
          onOpenExternalSync={() => setShowExternalSyncModal(true)}
          onOpenPlanModal={() => setShowPlanModal(true)}
          onOpenSupportModal={() => setShowSupportModal(true)}
          onOpenDemo={(id) => {
            setInitialEditorMode('normal');
            setInitialReferencePdf(null);
            void handleOpenDemo(id);
          }}
          onCreateDocument={(title, options) =>
            void handleCreateDocument(title, options)
          }
          onOpenDocument={(doc) => {
            setInitialEditorMode('normal');
            setInitialReferencePdf(null);
            handleUnlinkDirectory();
            setActiveDoc(doc);
          }}
          onTogglePinDocument={(doc) => void handleTogglePinDocument(doc)}
          onDuplicateDocument={(doc) => void handleDuplicateDocument(doc)}
          onDeleteDocument={(id) => void handleDeleteDocument(id)}
          onImportFile={handleImportFile}
          onImportDirectory={handleImportDirectory}
          onImportDataTransfer={handleImportDataTransfer}
        />
      )}

      {showLauncherPaperModal && !activeDoc && (
        <CitationsModal
          references={[]}
          onUpdateReferences={(refs) => {
            if (refs.length > 0) {
              handleCreateDocumentFromPaper(refs);
            }
          }}
          onCreateReadingNote={(ref) => handleCreateDocumentFromPaper([ref])}
          onOpenPdfSideBySide={(title, url, options) =>
            handleCreateDocumentFromPaper([], {
              title,
              url,
              isObjectUrl: options?.isObjectUrl,
              arxivId: options?.arxivId,
              file: options?.file,
            })
          }
          onClose={() => setShowLauncherPaperModal(false)}
        />
      )}

      {showExternalSyncModal && (
        <ExternalSyncModal
          config={featureConfig}
          activeDocument={activeDoc}
          linkedDirHandle={linkedDirHandle}
          onSetLinkedDirHandle={(dir) => {
            if (dir) {
              void handleLinkDirectory(dir, { enableLiveSync: true });
            } else {
              handleUnlinkDirectory();
            }
          }}
          onOpenImportedDocument={persistAndOpenImported}
          onClose={() => setShowExternalSyncModal(false)}
        />
      )}

      {featureConfig.cloudFeaturesEnabled && showPlanModal && (
        <SupportPlanModal
          config={featureConfig}
          account={account}
          usedBytes={usedBytes}
          onUpdateAccount={handleUpdateAccount}
          onClose={() => setShowPlanModal(false)}
        />
      )}

      {featureConfig.supportEnabled && showSupportModal && (
        <SupportModal
          config={featureConfig}
          onClose={() => setShowSupportModal(false)}
        />
      )}
    </>
  );
}
