export type DriveFile = {
  id: string;
  name: string;
  mimeType: string;
  webViewLink?: string;
  size?: string;
  modifiedTime?: string;
  shortcutDetails?: {
    targetId?: string;
    targetMimeType?: string;
  };
};

type DriveListResponse = {
  files?: DriveFile[];
  error?: {
    message?: string;
  };
};

export const supportedMimeTypes = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/tiff",
  "application/pdf"
]);

async function getAccessToken() {
  const response = await fetch(
    "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=https://www.googleapis.com/auth/drive.readonly",
    {
      headers: {
        "Metadata-Flavor": "Google"
      }
    }
  );

  if (!response.ok) {
    throw new Error(`Could not get Cloud Run service-account token (${response.status}).`);
  }

  const token = await response.json() as { access_token?: string };

  if (!token.access_token) {
    throw new Error("Cloud Run service-account token response did not include an access token.");
  }

  return token.access_token;
}

export function getDriveFolderId() {
  return process.env.DRIVE_INTAKE_FOLDER_ID || "1BoCO1-I2d8ZBJTK76sWoIsCXev1XKP3M";
}

export function classifyDriveFile(mimeType: string) {
  if (mimeType === "application/pdf") return "pdf";
  if (mimeType.startsWith("image/")) return "image";
  return "unsupported";
}

export function driveFileUsabilityMessage(file: DriveFile) {
  if (supportedMimeTypes.has(file.mimeType)) return null;
  if (file.mimeType === "application/vnd.google-apps.shortcut") {
    return `Shortcut detected${file.shortcutDetails?.targetMimeType ? ` to ${file.shortcutDetails.targetMimeType}` : ""}. Move or upload the actual PDF/image into this folder.`;
  }
  if (file.mimeType.startsWith("application/vnd.google-apps.")) {
    return "Google Docs/Sheets/Slides files are not source images. Upload/export as PDF first.";
  }
  return `Unsupported Drive MIME type: ${file.mimeType}.`;
}

export async function listDriveIntakeFiles(folderId = getDriveFolderId()) {
  const token = await getAccessToken();
  const params = new URLSearchParams({
    q: `'${folderId}' in parents and trashed = false`,
    fields: "files(id,name,mimeType,webViewLink,size,modifiedTime,shortcutDetails(targetId,targetMimeType))",
    orderBy: "name",
    pageSize: "100",
    supportsAllDrives: "true",
    includeItemsFromAllDrives: "true"
  });
  const response = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
  const body = await response.json() as DriveListResponse;

  if (!response.ok) {
    throw new Error(body.error?.message || `Drive folder scan failed (${response.status}).`);
  }

  return body.files || [];
}

export async function downloadDriveFile(driveFileId: string) {
  const token = await getAccessToken();
  const response = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(driveFileId)}?alt=media`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    throw new Error(`Drive file download failed (${response.status}).`);
  }

  return Buffer.from(await response.arrayBuffer());
}
