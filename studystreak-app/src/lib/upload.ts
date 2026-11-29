/**
 * Safe text extraction for uploaded notes. Only plain-text formats are accepted; nothing is stored
 * and nothing is executed. Checks size, extension, MIME type and content (no binary / NUL bytes).
 */
export const MAX_UPLOAD_BYTES = 512 * 1024;
const ALLOWED_EXT = ['.txt', '.md', '.markdown', '.csv'];
const ALLOWED_MIME = ['text/plain', 'text/markdown', 'text/x-markdown', 'text/csv', 'application/octet-stream', ''];

export type ExtractResult = { ok: true; text: string; name: string } | { ok: false; status: number; error: string };

export async function extractText(file: File | null): Promise<ExtractResult> {
  if (!file || typeof file === 'string') return { ok: false, status: 422, error: 'Choose a file to upload' };
  const name = file.name.slice(0, 200);
  const ext = name.toLowerCase().slice(name.lastIndexOf('.'));
  if (!ALLOWED_EXT.includes(ext)) return { ok: false, status: 415, error: 'Only .txt, .md and .csv files are supported. For PDFs or Word files, copy and paste the text.' };
  if (!ALLOWED_MIME.includes(file.type)) return { ok: false, status: 415, error: 'Unsupported file type' };
  if (file.size === 0) return { ok: false, status: 422, error: 'The file is empty' };
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, status: 413, error: 'Files must be 512 KB or smaller' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.includes(0)) return { ok: false, status: 415, error: 'That file does not look like plain text' };
  let text: string;
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return { ok: false, status: 415, error: 'The file must be UTF-8 text' };
  }
  return { ok: true, name, text: text.replace(/\r\n/g, '\n').slice(0, 60_000) };
}
