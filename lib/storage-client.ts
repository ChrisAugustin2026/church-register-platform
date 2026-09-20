const storageScope = "https://www.googleapis.com/auth/devstorage.read_write";

async function getAccessToken() {
  const response = await fetch(
    `http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token?scopes=${encodeURIComponent(storageScope)}`,
    {
      headers: {
        "Metadata-Flavor": "Google"
      }
    }
  );

  if (!response.ok) {
    throw new Error(`Could not get Cloud Storage token (${response.status}).`);
  }

  const token = await response.json() as { access_token?: string };

  if (!token.access_token) {
    throw new Error("Cloud Storage token response did not include an access token.");
  }

  return token.access_token;
}

export function getPreviewBucketName() {
  return process.env.PREVIEW_BUCKET_NAME || "church-register-page-previews-220122764758";
}

export async function readObject(bucket: string, objectName: string) {
  const token = await getAccessToken();
  const response = await fetch(
    `https://storage.googleapis.com/storage/v1/b/${encodeURIComponent(bucket)}/o/${encodeURIComponent(objectName)}?alt=media`,
    {
      headers: {
        Authorization: `Bearer ${token}`
      }
    }
  );

  if (response.status === 404) {
    return null;
  }

  if (!response.ok) {
    throw new Error(`Could not read Cloud Storage object (${response.status}).`);
  }

  return Buffer.from(await response.arrayBuffer());
}

export async function writeObject(bucket: string, objectName: string, contentType: string, content: Buffer) {
  const token = await getAccessToken();
  const response = await fetch(
    `https://storage.googleapis.com/upload/storage/v1/b/${encodeURIComponent(bucket)}/o?uploadType=media&name=${encodeURIComponent(objectName)}`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": contentType
      },
      body: new Uint8Array(content)
    }
  );

  if (!response.ok) {
    throw new Error(`Could not write Cloud Storage object (${response.status}).`);
  }
}
