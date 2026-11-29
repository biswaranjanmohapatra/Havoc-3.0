import { ApiError, withApi } from '@/lib/api/handler';
import { extractText, MAX_UPLOAD_BYTES } from '@/lib/upload';

/** Reads an uploaded plain-text notes file and returns its text (not stored). */
export const POST = withApi({ rawBody: true, rateLimit: { bucket: 'upload', max: 30, windowSeconds: 3600 } }, async ({ req }) => {
  const len = Number(req.headers.get('content-length') ?? '0');
  if (len > MAX_UPLOAD_BYTES + 16 * 1024) throw new ApiError(413, 'Files must be 512 KB or smaller');
  if (!(req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) throw new ApiError(415, 'Expected a file upload');
  const form = await req.formData().catch(() => null);
  if (!form) throw new ApiError(400, 'Could not read the upload');
  const result = await extractText(form.get('file') as File | null);
  if (!result.ok) throw new ApiError(result.status, result.error);
  return { name: result.name, text: result.text, truncated: result.text.length >= 60_000 };
});
