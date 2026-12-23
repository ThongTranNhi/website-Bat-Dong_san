import { type FormEvent, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Field } from '../components/Modal';
import { Badge, Empty, ErrorBox, Loading, PageHeader, Pager } from '../components/ui';
import { query } from '../lib/api';
import { ARTICLE_STATUS_LABEL, ARTICLE_STATUS_TONE, formatDateTime } from '../lib/format';
import type { Article, ArticleDetail, Page } from '../lib/types';
import { useAction } from '../lib/useAction';
import { useApi } from '../lib/useApi';
import { useFilters } from '../lib/useFilters';

export function ArticlesPage() {
  const { values, page, update } = useFilters(['q', 'status'] as const);
  const [search, setSearch] = useState(values.q);
  const { data, error, loading, reload } = useApi<Page<Article>>(`/admin/articles${query({ ...values, page, pageSize: 20 })}`);

  function submit(event: FormEvent) {
    event.preventDefault();
    update({ q: search.trim() });
  }

  return (
    <>
      <PageHeader
        title="Nội dung website"
        description="Bài viết tin tức / thị trường do doanh nghiệp đăng. Bài đã đăng hiện ở trang Tin tức, trước các bài tĩnh có sẵn."
        actions={
          <Link to="/noi-dung/moi" className="btn btn-primary">
            + Viết bài
          </Link>
        }
      />
      <form className="filters" onSubmit={submit} role="search">
        <input type="search" placeholder="Tìm tiêu đề" value={search} onChange={(event) => setSearch(event.target.value)} aria-label="Tìm bài viết" />
        <select value={values.status} onChange={(event) => update({ status: event.target.value })} aria-label="Trạng thái">
          <option value="">Mọi trạng thái</option>
          {Object.entries(ARTICLE_STATUS_LABEL).map(([code, label]) => (
            <option key={code} value={code}>
              {label}
            </option>
          ))}
        </select>
        <button type="submit" className="btn">
          Tìm
        </button>
      </form>
      <ErrorBox error={error} onRetry={reload} />
      {loading && !data ? <Loading /> : null}
      {data && data.items.length === 0 ? <Empty>Chưa có bài viết.</Empty> : null}
      {data && data.items.length > 0 ? (
        <div className="card card-flush">
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>Tiêu đề</th>
                  <th>Chuyên mục</th>
                  <th>Trạng thái</th>
                  <th>Tác giả</th>
                  <th>Đăng lúc</th>
                  <th>Cập nhật</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((article) => (
                  <tr key={article.id}>
                    <td>
                      <Link className="cell-title" to={`/noi-dung/${article.id}`}>
                        {article.title}
                      </Link>
                      <div className="muted small">/{article.slug}</div>
                    </td>
                    <td>{article.category}</td>
                    <td>
                      <Badge tone={ARTICLE_STATUS_TONE[article.status]}>{ARTICLE_STATUS_LABEL[article.status]}</Badge>
                    </td>
                    <td>{article.author.displayName ?? '—'}</td>
                    <td className="small">{formatDateTime(article.publishedAt)}</td>
                    <td className="small">{formatDateTime(article.updatedAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pager page={data.page} totalPages={data.totalPages} totalItems={data.totalItems} onPage={(next) => update({ page: String(next) })} />
        </div>
      ) : null}
    </>
  );
}

const CATEGORIES = ['Thị trường', 'Quy hoạch - Dự án', 'Pháp lý', 'Kinh nghiệm mua bán', 'Tin doanh nghiệp'];
const EMPTY = { title: '', slug: '', summary: '', body: '', category: CATEGORIES[0], coverUrl: '' };

export function ArticleEditorPage() {
  const { articleId } = useParams();
  const isNew = !articleId || articleId === 'moi';
  const navigate = useNavigate();
  const existing = useApi<ArticleDetail>(isNew ? null : `/admin/articles/${articleId}`);
  const save = useAction();
  const status = useAction();
  const [form, setForm] = useState(EMPTY);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    const article = existing.data;
    if (article) setForm({ title: article.title, slug: article.slug, summary: article.summary ?? '', body: article.body, category: article.category, coverUrl: article.coverUrl ?? '' });
  }, [existing.data]);

  const set = (key: keyof typeof EMPTY) => (event: { target: { value: string } }) => setForm((current) => ({ ...current, [key]: event.target.value }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body = {
      title: form.title,
      body: form.body,
      category: form.category,
      summary: form.summary.trim() || null,
      coverUrl: form.coverUrl.trim() || null,
      ...(form.slug.trim() ? { slug: form.slug.trim() } : {}),
    };
    const result = isNew ? await save.run<ArticleDetail>('/admin/articles', 'POST', body) : await save.run<ArticleDetail>(`/admin/articles/${articleId}`, 'PATCH', body);
    if (!result) return;
    setNotice('Đã lưu bài viết.');
    if (isNew) navigate(`/noi-dung/${result.id}`, { replace: true });
    else existing.reload();
  }

  async function changeStatus(next: 'PUBLISHED' | 'ARCHIVED' | 'DRAFT') {
    if (await status.run(`/admin/articles/${articleId}/status`, 'POST', { status: next })) {
      setNotice(next === 'PUBLISHED' ? 'Bài viết đã hiển thị trên website.' : next === 'ARCHIVED' ? 'Đã gỡ bài viết khỏi website.' : 'Đã đưa bài viết về nháp.');
      existing.reload();
    }
  }

  if (!isNew && existing.loading && !existing.data) return <Loading />;
  const article = existing.data;

  return (
    <>
      <PageHeader
        title={isNew ? 'Viết bài mới' : 'Sửa bài viết'}
        description={article ? `Trạng thái: ${ARTICLE_STATUS_LABEL[article.status]} · cập nhật ${formatDateTime(article.updatedAt)}` : 'Bài mới được lưu dưới dạng nháp.'}
        actions={
          article ? (
            <>
              {article.status !== 'PUBLISHED' ? (
                <button type="button" className="btn btn-primary" disabled={status.busy} onClick={() => void changeStatus('PUBLISHED')}>
                  Đăng lên website
                </button>
              ) : (
                <button type="button" className="btn" disabled={status.busy} onClick={() => void changeStatus('ARCHIVED')}>
                  Gỡ khỏi website
                </button>
              )}
              {article.status === 'ARCHIVED' ? (
                <button type="button" className="btn" disabled={status.busy} onClick={() => void changeStatus('DRAFT')}>
                  Đưa về nháp
                </button>
              ) : null}
            </>
          ) : null
        }
      />
      {notice ? (
        <div className="alert alert-success" role="status">
          {notice}
        </div>
      ) : null}
      <ErrorBox error={existing.error ?? status.error} onRetry={existing.error ? existing.reload : undefined} />
      <form className="card" onSubmit={(event) => void submit(event)}>
        <div className="form-grid">
          <div className="span-2">
            <Field label="Tiêu đề *">
              <input required minLength={5} maxLength={200} value={form.title} onChange={set('title')} />
            </Field>
          </div>
          <Field label="Chuyên mục *">
            <select value={form.category} onChange={set('category')}>
              {[...new Set([...CATEGORIES, form.category])].map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Đường dẫn (slug)" hint="Bỏ trống để tạo tự động từ tiêu đề. Chỉ chữ thường không dấu, số và gạch ngang.">
            <input pattern="[a-z0-9]+(-[a-z0-9]+)*" maxLength={160} value={form.slug} onChange={set('slug')} />
          </Field>
          <div className="span-2">
            <Field label="Ảnh bìa (URL)" hint="Đường dẫn https:// hoặc ảnh trong website (bắt đầu bằng /).">
              <input maxLength={500} pattern="(https://|/[^/]).*" value={form.coverUrl} onChange={set('coverUrl')} />
            </Field>
          </div>
          <div className="span-2">
            <Field label="Tóm tắt">
              <textarea maxLength={500} value={form.summary} onChange={set('summary')} />
            </Field>
          </div>
          <div className="span-2">
            <Field label="Nội dung *" hint="Văn bản thuần; mỗi đoạn cách nhau một dòng trống. Website hiển thị dạng văn bản (không chạy HTML).">
              <textarea className="article-body" required minLength={20} maxLength={50000} value={form.body} onChange={set('body')} />
            </Field>
          </div>
        </div>
        <ErrorBox error={save.error} />
        <div className="row">
          <button type="submit" className="btn btn-primary" disabled={save.busy}>
            {save.busy ? 'Đang lưu…' : 'Lưu'}
          </button>
          <Link to="/noi-dung" className="btn">
            Về danh sách
          </Link>
          {article?.status === 'PUBLISHED' ? (
            <a className="btn" href={`/news.html?read=${encodeURIComponent(`api-${article.slug}`)}`} target="_blank" rel="noreferrer">
              Xem trên website ↗
            </a>
          ) : null}
        </div>
      </form>
    </>
  );
}
