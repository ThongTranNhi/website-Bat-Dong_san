/**
 * Lấy chữ thuần từ đoạn HTML của website tĩnh (nhập dữ liệu mẫu). Kết quả là văn bản, không bao giờ là HTML:
 * nơi hiển thị vẫn phải escape như mọi chuỗi khác.
 */
const ENTITIES: Readonly<Record<string, string>> = { amp: '&', quot: '"', '#39': "'", lt: '<', gt: '>' };

/** Giải mã 5 entity cơ bản trong MỘT lượt: `&amp;lt;` → `&lt;` (không giải mã hai lần thành `<`). */
export function decodeHtmlEntities(value: string): string {
  return value.replace(/&(amp|quot|#39|lt|gt);/g, (_entity, name: string) => ENTITIES[name] ?? '');
}

/** Bỏ thẻ HTML (lặp tới khi không còn thẻ, rồi bỏ dấu `<` `>` còn sót), sau đó giải mã entity và gộp khoảng trắng. */
export function htmlToText(html: string): string {
  let text = html;
  let previous: string;
  do {
    previous = text;
    text = text.replace(/<[^<>]*>/g, '');
  } while (text !== previous);
  return decodeHtmlEntities(text.replace(/[<>]/g, ''))
    .replace(/\s+/g, ' ')
    .trim();
}
