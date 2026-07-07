/**
 * Google Drive and Docs API Services
 */

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  createdTime: string;
}

/**
 * Searches for a folder with a specific name in Google Drive
 */
export async function findFolder(accessToken: string, folderName: string): Promise<string | null> {
  const query = encodeURIComponent(`name = '${folderName}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`);
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name)`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Error buscando la carpeta: ${await response.text()}`);
  }

  const data = await response.json();
  if (data.files && data.files.length > 0) {
    return data.files[0].id;
  }
  return null;
}

/**
 * Creates a folder in Google Drive
 */
export async function createFolder(accessToken: string, folderName: string): Promise<string> {
  const url = 'https://www.googleapis.com/drive/v3/files';
  
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (!response.ok) {
    throw new Error(`Error creando la carpeta '${folderName}': ${await response.text()}`);
  }

  const data = await response.json();
  return data.id;
}

/**
 * Lists files inside a specific folder
 */
export async function listFiles(accessToken: string, folderId: string): Promise<DriveFile[]> {
  const query = encodeURIComponent(`'${folderId}' in parents and trashed = false`);
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=files(id,name,mimeType,size,createdTime)&orderBy=createdTime desc`;

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Error al listar archivos: ${await response.text()}`);
  }

  const data = await response.json();
  return data.files || [];
}

/**
 * Exports a Google Doc as plain text
 */
export async function exportGoogleDocAsText(accessToken: string, fileId: string): Promise<string> {
  const url = `https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=text/plain`;
  
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Error al exportar el documento: ${await response.text()}`);
  }

  return await response.text();
}

/**
 * Downloads a file (like PDF) as base64 string
 */
export async function downloadFileAsBase64(accessToken: string, fileId: string): Promise<string> {
  const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
  
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!response.ok) {
    throw new Error(`Error al descargar el archivo: ${await response.text()}`);
  }

  const blob = await response.blob();
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const base64String = reader.result as string;
      // Extract the pure base64 part
      const base64Data = base64String.split(',')[1];
      resolve(base64Data);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

/**
 * Uploads a local file to a Google Drive folder.
 * If convertToGoogleDoc is true (e.g., for DOCX), it converts it to a Google Doc.
 */
export async function uploadFileToDrive(
  accessToken: string,
  folderId: string,
  file: File,
  convertToGoogleDoc: boolean = false
): Promise<DriveFile> {
  const metadata = {
    name: file.name,
    parents: [folderId],
    mimeType: convertToGoogleDoc ? 'application/vnd.google-apps.document' : undefined,
  };

  const boundary = 'upload_boundary_academic_advisor';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  // Read file as base64 or arrayBuffer
  const fileBytes = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

  const contentType = file.type || 'application/octet-stream';
  
  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    `Content-Type: ${contentType}\r\n` +
    'Content-Transfer-Encoding: base64\r\n\r\n' +
    fileBytes +
    closeDelimiter;

  const url = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart';
  
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartRequestBody,
  });

  if (!response.ok) {
    throw new Error(`Error subiendo archivo: ${await response.text()}`);
  }

  return await response.json();
}

/**
 * Creates a Google Doc from HTML content inside a folder
 */
export async function createGoogleDocFromHTML(
  accessToken: string,
  folderId: string,
  name: string,
  htmlContent: string
): Promise<{ id: string; alternateLink?: string; webViewLink?: string }> {
  const metadata = {
    name: name,
    mimeType: 'application/vnd.google-apps.document',
    parents: [folderId],
  };

  const boundary = 'diagnostic_report_boundary';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    'Content-Type: text/html; charset=UTF-8\r\n\r\n' +
    htmlContent +
    closeDelimiter;

  const url = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink';

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartRequestBody,
  });

  if (!response.ok) {
    throw new Error(`Error al crear el informe en Docs: ${await response.text()}`);
  }

  return await response.json();
}

/**
 * Uploads a raw Blob to Google Drive in a specific folder
 */
export async function uploadBlobToDrive(
  accessToken: string,
  folderId: string,
  blob: Blob,
  fileName: string,
  mimeType: string
): Promise<{ id: string; alternateLink?: string; webViewLink?: string }> {
  const metadata = {
    name: fileName,
    parents: [folderId],
  };

  const boundary = 'upload_blob_boundary_academic_advisor';
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const fileBytes = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = reader.result as string;
      resolve(result.split(',')[1]);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });

  const multipartRequestBody =
    delimiter +
    'Content-Type: application/json; charset=UTF-8\r\n\r\n' +
    JSON.stringify(metadata) +
    delimiter +
    `Content-Type: ${mimeType}\r\n` +
    'Content-Transfer-Encoding: base64\r\n\r\n' +
    fileBytes +
    closeDelimiter;

  const url = 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink,alternateLink';
  
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body: multipartRequestBody,
  });

  if (!response.ok) {
    throw new Error(`Error al subir el archivo a Drive: ${await response.text()}`);
  }

  return await response.json();
}

