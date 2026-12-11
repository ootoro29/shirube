'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DeckItem, ShirubeDocument } from '@/types/shirube';
import {
  DEMO_CALCULUS_ID,
  createDemoCalculusDocument,
  createDemoLinearAlgebraDocument,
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
  readDocumentFromDirectoryHandle,
  writeDocumentToDirectoryHandle,
  type FsDirectoryHandleLike,
} from '@/lib/fsSync';
import { loadDocumentFromGitHub, parseGitHubInput } from '@/lib/githubLoader';
import {
  deleteDocument,
  listDocuments,
  saveDocument,
} from '@/lib/storage';
import { generateWorkspaceId } from '@/lib/slug';
import { cloneDeckWithFreshIds } from '@/lib/tree';
import { SHIRUBE_SCHEMA_VERSION } from '@/lib/version';
import LauncherView from './LauncherView';
import DocumentEditorView from './DocumentEditorView';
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
  const [saveState, setSaveState] = useState<'saved' | 'saving'>('saved');

  // Linked local folder handle (File System Access API) for bidirectional live sync
  const [linkedDirHandle, setLinkedDirHandle] =
    useState<FsDirectoryHandleLike | null>(null);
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
    try {
      const list = await listDocuments();
      setDocuments(list);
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

  const schedulePersist = useCallback(
    (doc: ShirubeDocument) => {
      setSaveState('saving');
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
      saveTimerRef.current = setTimeout(() => {
        void saveDocument(doc).then(async () => {
          setSaveState('saved');
          const dir = linkedDirRef.current;
          if (dir && liveSyncEnabledRef.current) {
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
      setLinkedDirHandle(dir);
      if (options?.loadedDoc) {
        const currentId = activeDocRef.current?.id;
        const merged: ShirubeDocument = currentId
          ? { ...options.loadedDoc, id: currentId, isDemo: false }
          : options.loadedDoc;
        await saveDocument(merged);
        setActiveDoc(merged);
        void refreshDocuments();
      }
      try {
        lastFingerprintRef.current = await computeDirectoryFingerprint(dir);
      } catch {
        lastFingerprintRef.current = null;
      }
      setLiveSync({
        enabled: options?.enableLiveSync ?? true,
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

  const handleToggleLiveSync = useCallback((enabled: boolean) => {
    setLiveSync((prev) => ({ ...prev, enabled, error: null }));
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
    await saveDocument(freshCopy);
    setLinkedDirHandle(null);
    setActiveDoc(freshCopy);
    void refreshDocuments();
  };

  const handleCreateDocument = async (title: string) => {
    const doc = createEmptyDocument(title);
    await saveDocument(doc);
    setLinkedDirHandle(null);
    setActiveDoc(doc);
    void refreshDocuments();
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
    await saveDocument(imported);
    setLinkedDirHandle(dirHandle);
    setActiveDoc(imported);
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
          saveState={saveState}
          featureConfig={featureConfig}
          account={account}
          linkedDirHandle={linkedDirHandle}
          liveSync={liveSync}
          onLinkDirectory={handleLinkDirectory}
          onUnlinkDirectory={handleUnlinkDirectory}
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
          loading={loading}
          featureConfig={featureConfig}
          account={account}
          usedBytes={usedBytes}
          onOpenExternalSync={() => setShowExternalSyncModal(true)}
          onOpenPlanModal={() => setShowPlanModal(true)}
          onOpenSupportModal={() => setShowSupportModal(true)}
          onOpenDemo={(id) => void handleOpenDemo(id)}
          onCreateDocument={(title) => void handleCreateDocument(title)}
          onOpenDocument={(doc) => {
            setLinkedDirHandle(null);
            setActiveDoc(doc);
          }}
          onDuplicateDocument={(doc) => void handleDuplicateDocument(doc)}
          onDeleteDocument={(id) => void handleDeleteDocument(id)}
          onImportFile={handleImportFile}
          onImportDirectory={handleImportDirectory}
          onImportDataTransfer={handleImportDataTransfer}
        />
      )}

      {showExternalSyncModal && (
        <ExternalSyncModal
          config={featureConfig}
          activeDocument={activeDoc}
          linkedDirHandle={linkedDirHandle}
          onSetLinkedDirHandle={setLinkedDirHandle}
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
