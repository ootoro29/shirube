import type { ShirubeDocument } from '@/types/shirube';
import { buildDocumentZipBlob, importDocumentFromZip } from './documentCodec';

export interface GoogleDriveFileEntry {
  id: string;
  name: string;
  modifiedTime?: string;
  webViewLink?: string;
}

interface GisTokenResponse {
  access_token?: string;
  error?: string;
}

interface GisWindow extends Window {
  google?: {
    accounts?: {
      oauth2?: {
        initTokenClient: (config: {
          client_id: string;
          scope: string;
          callback: (resp: GisTokenResponse) => void;
        }) => {
          requestAccessToken: (opts?: { prompt?: string }) => void;
        };
      };
    };
  };
}

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SHIRUBE_MIME = 'application/zip';

let cachedAccessToken: string | null = null;
let gisLoadPromise: Promise<void> | null = null;

function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Browser environment required'));
  }
  if ((window as GisWindow).google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (!gisLoadPromise) {
    gisLoadPromise = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = GIS_SCRIPT_URL;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () =>
        reject(new Error('Google Identity Services スクリプトの読み込みに失敗しました。'));
      document.head.appendChild(script);
    });
  }
  return gisLoadPromise;
}

/**
 * Requests a client-side OAuth2 access token from Google Identity Services (no backend required).
 */
export async function authorizeGoogleDrive(clientId: string): Promise<string> {
  if (!clientId.trim()) {
    throw new Error(
      'NEXT_PUBLIC_GOOGLE_CLIENT_ID が未設定です。Google Cloud Console で OAuth クライアント ID を発行して環境変数に設定してください。'
    );
  }
  if (cachedAccessToken) return cachedAccessToken;

  await loadGisScript();
  const oauth2 = (window as GisWindow).google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth2 クライアントを初期化できませんでした。');
  }

  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: DRIVE_SCOPE,
      callback: (resp) => {
        if (resp.error || !resp.access_token) {
          reject(new Error(`Google Drive 認証に失敗しました (${resp.error || 'cancelled'})`));
          return;
        }
        cachedAccessToken = resp.access_token;
        resolve(resp.access_token);
      },
    });
    client.requestAccessToken({ prompt: '' });
  });
}

export function disconnectGoogleDrive(): void {
  cachedAccessToken = null;
}

export function isGoogleDriveAuthorized(): boolean {
  return cachedAccessToken !== null;
}

/**
 * Lists Shirube ZIP archives previously saved by this app in the user's Google Drive.
 */
export async function listGoogleDriveDocuments(
  clientId: string
): Promise<GoogleDriveFileEntry[]> {
  const token = await authorizeGoogleDrive(clientId);
  const query = encodeURIComponent(
    "trashed = false and name contains '.shirube.zip'"
  );
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime,webViewLink)`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) {
    if (res.status === 401) cachedAccessToken = null;
    throw new Error(`Google Drive ファイル一覧の取得に失敗しました (HTTP ${res.status})`);
  }
  const data = (await res.json()) as { files?: GoogleDriveFileEntry[] };
  return data.files ?? [];
}

/**
 * Uploads (or updates) a ShirubeDocument as a `.shirube.zip` archive directly to the user's Google Drive.
 */
export async function saveDocumentToGoogleDrive(
  clientId: string,
  doc: ShirubeDocument
): Promise<GoogleDriveFileEntry> {
  const token = await authorizeGoogleDrive(clientId);
  const { blob, filename } = await buildDocumentZipBlob(doc);
  const driveFileName = filename.replace(/\.zip$/i, '.shirube.zip');

  // Check if an existing file with the same name exists in Drive
  const existingList = await listGoogleDriveDocuments(clientId);
  const existing = existingList.find((f) => f.name === driveFileName);

  const metadata = {
    name: driveFileName,
    mimeType: SHIRUBE_MIME,
  };

  const form = new FormData();
  form.append(
    'metadata',
    new Blob([JSON.stringify(metadata)], { type: 'application/json' })
  );
  form.append('file', blob);

  const uploadUrl = existing
    ? `https://www.googleapis.com/upload/drive/v3/files/${existing.id}?uploadType=multipart&fields=id,name,modifiedTime,webViewLink`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,webViewLink';

  const res = await fetch(uploadUrl, {
    method: existing ? 'PATCH' : 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: form,
  });

  if (!res.ok) {
    if (res.status === 401) cachedAccessToken = null;
    throw new Error(`Google Drive への保存に失敗しました (HTTP ${res.status})`);
  }

  return (await res.json()) as GoogleDriveFileEntry;
}

/**
 * Downloads a `.shirube.zip` file from Google Drive and parses it into a ShirubeDocument.
 */
export async function loadDocumentFromGoogleDrive(
  clientId: string,
  fileId: string,
  fileName: string
): Promise<ShirubeDocument> {
  const token = await authorizeGoogleDrive(clientId);
  const res = await fetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${token}` },
    }
  );
  if (!res.ok) {
    if (res.status === 401) cachedAccessToken = null;
    throw new Error(`Google Drive からの読み込みに失敗しました (HTTP ${res.status})`);
  }
  const blob = await res.blob();
  const file = new File([blob], fileName, { type: SHIRUBE_MIME });
  return importDocumentFromZip(file);
}
