import { decodeHtmlEntities, htmlToText } from './html-text.js';

describe('htmlToText / decodeHtmlEntities (nhập dữ liệu mẫu từ website)', () => {
  it('giải mã một lượt: &amp;lt; thành &lt; chứ không thành <', () => {
    expect(decodeHtmlEntities('&amp;lt;script&amp;gt;')).toBe('&lt;script&gt;');
    expect(decodeHtmlEntities('Tom &amp; Jerry &quot;A&quot; &#39;B&#39; &lt;C&gt;')).toBe('Tom & Jerry "A" \'B\' <C>');
    expect(decodeHtmlEntities('&unknown; &#60;')).toBe('&unknown; &#60;');
  });

  it('bỏ hết thẻ, kể cả thẻ lồng nhau, không để sót <script', () => {
    expect(htmlToText('<b>Giá</b> <span class="x">12 tỷ</span>')).toBe('Giá 12 tỷ');
    for (const input of ['<scr<script>ipt>alert(1)</script>', '<<script>script>alert(1)<</script>/script>', '<img src=x onerror=alert(1)', 'a < b > c']) {
      const text = htmlToText(input);
      expect(text).not.toMatch(/<\s*\/?\s*script/i);
      expect(text).not.toContain('<img');
    }
  });

  it('entity đã escape vẫn hiện đúng chữ (văn bản thuần, nơi hiển thị tự escape)', () => {
    expect(htmlToText('<p>Hồ bơi &amp; gym &gt; 100 m²</p>')).toBe('Hồ bơi & gym > 100 m²');
  });
});
