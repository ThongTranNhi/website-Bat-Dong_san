/**
 * Báo cáo vi phạm Content Security Policy do trình duyệt gửi (report-uri: application/csp-report; Reporting API:
 * application/reports+json). Chỉ giữ vài trường cần để chỉnh chính sách, cắt query string (có thể chứa token hoặc dữ
 * liệu cá nhân) và giới hạn độ dài; không lưu database.
 */
export interface CspViolation {
  directive: string;
  blocked: string;
  document: string;
  source: string | null;
  line: number | null;
  disposition: 'enforce' | 'report';
}

/** Content-Type của báo cáo CSP (configureApp đọc chúng dạng text). */
export const CSP_REPORT_CONTENT_TYPES = ['application/csp-report', 'application/reports+json'];

const MAX_ITEMS = 5;
const MAX_TEXT = 200;
const KEYWORD = /^[a-z][a-z0-9-]{0,40}$/;

/** URL → origin + đường dẫn (bỏ query, fragment, thông tin đăng nhập); từ khóa như `inline`, `eval` giữ nguyên. */
export function redactUrl(value: unknown): string | null {
  if (typeof value !== 'string' || !value) return null;
  const text = value.trim();
  if (KEYWORD.test(text)) return text;
  try {
    const url = new URL(text);
    if (url.protocol === 'data:' || url.protocol === 'blob:') return url.protocol.slice(0, -1);
    return `${url.origin}${url.pathname}`.slice(0, MAX_TEXT);
  } catch {
    return null;
  }
}

function keyword(value: unknown): string | null {
  return typeof value === 'string' && KEYWORD.test(value.trim()) ? value.trim() : null;
}

function lineNumber(value: unknown): number | null {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 && n < 1e7 ? n : null;
}

function fromFields(fields: Record<string, unknown>, names: Record<keyof Omit<CspViolation, 'disposition'> | 'disposition', string[]>): CspViolation | null {
  const pick = (keys: string[]) => keys.map((k) => fields[k]).find((v) => v !== undefined && v !== null && v !== '');
  const rawDirective = pick(names.directive);
  const directive = keyword(typeof rawDirective === 'string' ? rawDirective.trim().split(' ')[0] : null);
  const document = redactUrl(pick(names.document));
  if (!directive || !document) return null;
  return {
    directive,
    blocked: redactUrl(pick(names.blocked)) ?? 'unknown',
    document,
    source: redactUrl(pick(names.source)),
    line: lineNumber(pick(names.line)),
    disposition: pick(names.disposition) === 'enforce' ? 'enforce' : 'report',
  };
}

const LEGACY = {
  directive: ['effective-directive', 'violated-directive'],
  blocked: ['blocked-uri'],
  document: ['document-uri'],
  source: ['source-file'],
  line: ['line-number'],
  disposition: ['disposition'],
};
const REPORTING_API = {
  directive: ['effectiveDirective'],
  blocked: ['blockedURL'],
  document: ['documentURL'],
  source: ['sourceFile'],
  line: ['lineNumber'],
  disposition: ['disposition'],
};

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Đọc body (chuỗi JSON hoặc object đã parse) → tối đa 5 vi phạm hợp lệ; body sai định dạng → mảng rỗng. */
export function parseCspReports(body: unknown): CspViolation[] {
  let data = body;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      return [];
    }
  }
  const results: CspViolation[] = [];
  if (isObject(data) && isObject(data['csp-report'])) {
    const item = fromFields(data['csp-report'], LEGACY);
    if (item) results.push(item);
  } else if (Array.isArray(data)) {
    for (const entry of data.slice(0, MAX_ITEMS)) {
      if (isObject(entry) && entry.type === 'csp-violation' && isObject(entry.body)) {
        const item = fromFields(entry.body, REPORTING_API);
        if (item) results.push(item);
      }
    }
  }
  return results.slice(0, MAX_ITEMS);
}
