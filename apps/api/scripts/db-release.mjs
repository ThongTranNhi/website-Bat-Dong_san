// Công cụ phát hành database (Supabase) cho Release v1.0 — mọi lệnh CHỈ ĐỌC (transaction READ ONLY), không cần Docker.
//
// Chạy từ apps/api, đọc DIRECT_URL và DATABASE_SSL_CA_PATH trong .env (không in chuỗi kết nối, mật khẩu hay dữ liệu):
//   node --env-file=.env scripts/db-release.mjs precheck
//   node --env-file=.env scripts/db-release.mjs backup [thư mục]     # mặc định ~/asteria-backups/<thời gian>
//   node --env-file=.env scripts/db-release.mjs postcheck <manifest.json của bản sao lưu>
//
// backup: mọi bảng schema public trong MỘT snapshot nhất quán (REPEATABLE READ): các hàng dạng JSON + số hàng + md5,
// kèm định nghĩa cột / ràng buộc / index / enum / RLS / quyền. Thư mục quyền 700, tệp 600. Bản sao lưu có dữ liệu cá nhân:
// KHÔNG commit, KHÔNG tải lên GitHub hay dịch vụ chia sẻ. Khôi phục: xem docs/DEPLOYMENT.md (cần duyệt).
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const pg = createRequire(createRequire(resolve('package.json')).resolve('@prisma/adapter-pg'))('pg');

const PENDING = ['20261224090000_crm_pipeline', '20261224100000_platform_operations'];
const NEW_TABLES = ['lead_activities', 'appointments', 'deals', 'articles', 'abuse_reports', 'notifications', 'app_settings', 'audit_logs'];
const NEW_TYPES = ['lead_activity_type', 'appointment_status', 'deal_status', 'article_status', 'abuse_reason', 'abuse_report_status'];
const NEW_LEAD_COLUMNS = ['assignee_id', 'assigned_at', 'first_contacted_at', 'closed_at', 'lost_reason', 'last_activity_at'];
const NEW_PERMISSIONS = [
  'crm.leads.manage', 'crm.leads.work', 'crm.reports.read', 'content.articles.manage', 'platform.abuse_reports.manage',
  'platform.notifications.send', 'platform.settings.manage', 'platform.audit_logs.read',
];
const CLIENT_ROLES = ['anon', 'authenticated'];

function connectionString() {
  if (!process.env.DIRECT_URL) throw new Error('Thiếu DIRECT_URL trong .env (Session pooler 5432 hoặc kết nối trực tiếp)');
  const url = new URL(process.env.DIRECT_URL);
  for (const p of ['sslmode', 'sslcert', 'sslkey', 'sslrootcert', 'sslaccept', 'uselibpqcompat', 'pgbouncer', 'connection_limit']) url.searchParams.delete(p);
  return url.toString();
}

async function readOnly(work) {
  if (!process.env.DATABASE_SSL_CA_PATH) throw new Error('Thiếu DATABASE_SSL_CA_PATH trong .env');
  const db = new pg.Client({ connectionString: connectionString(), ssl: { ca: readFileSync(resolve(process.env.DATABASE_SSL_CA_PATH), 'utf8') } });
  await db.connect();
  try {
    await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const q = async (sql, params) => (await db.query(sql, params)).rows;
    return await work(q);
  } finally {
    await db.query('ROLLBACK').catch(() => {});
    await db.end();
  }
}

const project = () => (process.env.SUPABASE_URL ? new URL(process.env.SUPABASE_URL).hostname.split('.')[0] : 'không rõ');

async function migrations(q) {
  const rows = await q(`select migration_name, finished_at, rolled_back_at from "_prisma_migrations" order by started_at`);
  return {
    applied: rows.filter((r) => r.finished_at && !r.rolled_back_at).map((r) => r.migration_name),
    failed: rows.filter((r) => !r.finished_at && !r.rolled_back_at).map((r) => r.migration_name),
  };
}

async function objects(q) {
  const tables = (await q(`select tablename from pg_tables where schemaname='public' and tablename = any($1)`, [NEW_TABLES])).map((r) => r.tablename);
  const types = (await q(`select t.typname from pg_type t join pg_namespace n on n.oid=t.typnamespace where n.nspname='public' and t.typname = any($1)`, [NEW_TYPES])).map((r) => r.typname);
  const columns = (await q(`select column_name from information_schema.columns where table_schema='public' and table_name='leads' and column_name = any($1)`, [NEW_LEAD_COLUMNS])).map((r) => r.column_name);
  const manual = (await q(`select 1 from pg_enum e join pg_type t on t.oid=e.enumtypid where t.typname='lead_source' and e.enumlabel='MANUAL'`)).length > 0;
  const permissions = (await q(`select code from permissions where code = any($1)`, [NEW_PERMISSIONS])).map((r) => r.code);
  return { tables, types, columns, manual, permissions };
}

async function precheck() {
  const report = await readOnly(async (q) => {
    const [{ v }] = await q(`select current_setting('server_version') v`);
    const { applied, failed } = await migrations(q);
    const found = await objects(q);
    const roles = (await q(`select code from roles where code in ('ADMIN','TEAM_LEAD')`)).map((r) => r.code).sort();
    const [{ leads }] = await q(`select count(*)::int leads from leads`);
    return { v, applied, failed, found, roles, leads };
  });
  const problems = [];
  const pending = PENDING.filter((m) => !report.applied.includes(m));
  if (report.failed.length) problems.push(`migration lỗi dở dang: ${report.failed.join(', ')}`);
  if (pending.length !== PENDING.length) problems.push(`đã áp dụng một phần: ${PENDING.filter((m) => report.applied.includes(m)).join(', ')}`);
  for (const [label, list] of [['bảng', report.found.tables], ['kiểu enum', report.found.types], ['cột leads', report.found.columns], ['permission', report.found.permissions]]) {
    if (list.length) problems.push(`${label} đã tồn tại: ${list.join(', ')}`);
  }
  if (report.found.manual) problems.push('lead_source đã có MANUAL');
  if (report.roles.join() !== 'ADMIN,TEAM_LEAD') problems.push(`thiếu role: cần ADMIN, TEAM_LEAD (có: ${report.roles.join(', ') || 'không'})`);
  console.log(`Project Supabase: ${project()} · PostgreSQL ${report.v}`);
  console.log(`Migration đã áp dụng: ${report.applied.length} (mới nhất: ${report.applied.at(-1)})`);
  console.log(`Chờ áp dụng: ${pending.join(', ') || 'không'}`);
  console.log(`Số lead hiện có: ${report.leads}`);
  console.log(problems.length ? `KHÔNG ĐẠT:\n- ${problems.join('\n- ')}` : 'ĐẠT: database đúng trạng thái trước 2 migration, không có đối tượng trùng tên.');
  process.exitCode = problems.length ? 1 : 0;
}

async function backup(dirArg) {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dir = resolve(dirArg ?? join(homedir(), 'asteria-backups', `supabase-${stamp}`));
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const manifest = await readOnly(async (q) => {
    const tables = (await q(`select tablename from pg_tables where schemaname='public' order by 1`)).map((r) => r.tablename);
    const m = { at: new Date().toISOString(), project: project(), snapshot: (await q('select pg_current_snapshot()::text s'))[0].s, migrations: (await migrations(q)).applied, tables: {} };
    for (const t of tables) {
      const rows = (await q(`select row_to_json(x) r from public."${t}" x`)).map((r) => r.r);
      const [{ c, h }] = await q(`select count(*)::bigint c, md5(coalesce(string_agg(x::text, E'\\n' order by x::text), '')) h from public."${t}" x`);
      const file = join(dir, `${t}.json`);
      writeFileSync(file, JSON.stringify(rows), { mode: 0o600 });
      m.tables[t] = { rows: Number(c), md5: h };
    }
    m.schema = {
      columns: await q(`select table_name, column_name, ordinal_position, data_type, udt_name, character_maximum_length, is_nullable, column_default from information_schema.columns where table_schema='public' order by 1,3`),
      constraints: await q(`select r.relname tbl, c.conname, pg_get_constraintdef(c.oid) def from pg_constraint c join pg_class r on r.oid=c.conrelid join pg_namespace n on n.oid=r.relnamespace where n.nspname='public' order by 1,2`),
      indexes: await q(`select tablename, indexname, indexdef from pg_indexes where schemaname='public' order by 1,2`),
      enums: await q(`select t.typname, array_agg(e.enumlabel order by e.enumsortorder) labels from pg_type t join pg_enum e on e.enumtypid=t.oid join pg_namespace n on n.oid=t.typnamespace where n.nspname='public' group by 1 order by 1`),
      rls: await q(`select c.relname, c.relrowsecurity from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' order by 1`),
      grants: await q(`select grantee, table_name, privilege_type from information_schema.role_table_grants where table_schema='public' order by 1,2,3`),
    };
    return m;
  });
  const manifestFile = join(dir, 'manifest.json');
  writeFileSync(manifestFile, JSON.stringify(manifest, null, 2), { mode: 0o600 });
  try { chmodSync(dir, 0o700); } catch { /* Windows: quyền theo thư mục người dùng */ }
  const total = Object.values(manifest.tables).reduce((a, t) => a + t.rows, 0);
  console.log(`Đã sao lưu ${Object.keys(manifest.tables).length} bảng, ${total} hàng (project ${manifest.project}, ${manifest.migrations.length} migration).`);
  console.log(`Manifest: ${manifestFile}`);
}

async function postcheck(manifestPath) {
  if (!manifestPath) throw new Error('Cần đường dẫn manifest.json của bản sao lưu trước migration');
  const before = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const result = await readOnly(async (q) => {
    const changed = [];
    for (const [t, info] of Object.entries(before.tables)) {
      if (t === '_prisma_migrations' || t === 'permissions' || t === 'role_permissions') continue; // migration thêm hàng vào đây
      const [{ c, h }] = await q(`select count(*)::bigint c, md5(coalesce(string_agg(x::text, E'\\n' order by x::text), '')) h from public."${t}" x`);
      if (Number(c) !== info.rows || h !== info.md5) changed.push(`${t}: ${info.rows} → ${c}${h !== info.md5 ? ' (nội dung khác)' : ''}`);
    }
    const { applied, failed } = await migrations(q);
    const found = await objects(q);
    const rlsOff = (await q(`select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and c.relname = any($1) and not c.relrowsecurity`, [NEW_TABLES])).map((r) => r.relname);
    const grants = (await q(`select distinct grantee || ' → ' || table_name g from information_schema.role_table_grants where table_schema='public' and table_name = any($1) and grantee = any($2)`, [NEW_TABLES, CLIENT_ROLES])).map((r) => r.g);
    return { changed, applied, failed, found, rlsOff, grants };
  });
  const problems = [];
  const missing = PENDING.filter((m) => !result.applied.includes(m));
  if (missing.length) problems.push(`chưa áp dụng: ${missing.join(', ')}`);
  if (result.failed.length) problems.push(`migration lỗi: ${result.failed.join(', ')}`);
  if (result.found.tables.length !== NEW_TABLES.length) problems.push(`thiếu bảng: ${NEW_TABLES.filter((t) => !result.found.tables.includes(t)).join(', ')}`);
  if (result.found.types.length !== NEW_TYPES.length) problems.push('thiếu kiểu enum mới');
  if (result.found.columns.length !== NEW_LEAD_COLUMNS.length) problems.push('thiếu cột mới trên leads');
  if (!result.found.manual) problems.push('lead_source chưa có MANUAL');
  if (result.found.permissions.length !== NEW_PERMISSIONS.length) problems.push('thiếu permission mới');
  if (result.rlsOff.length) problems.push(`RLS chưa bật: ${result.rlsOff.join(', ')}`);
  if (result.grants.length) problems.push(`còn quyền cho client Supabase: ${result.grants.join(', ')}`);
  if (result.changed.length) problems.push(`dữ liệu cũ thay đổi so với bản sao lưu (có thể do website đang nhận dữ liệu mới): ${result.changed.join('; ')}`);
  console.log(problems.length ? `KIỂM TRA SAU MIGRATION — CẦN XEM:\n- ${problems.join('\n- ')}` : 'ĐẠT: 2 migration đã áp dụng, 8 bảng mới bật RLS, không grant cho anon/authenticated, dữ liệu cũ giữ nguyên.');
  process.exitCode = problems.length ? 1 : 0;
}

const [command, arg] = process.argv.slice(2);
const commands = { precheck, backup: () => backup(arg), postcheck: () => postcheck(arg) };
if (!commands[command]) {
  console.error('Dùng: node --env-file=.env scripts/db-release.mjs precheck | backup [thư mục] | postcheck <manifest.json>');
  process.exitCode = 2;
} else {
  await commands[command]().catch((error) => {
    // Không in error đầy đủ: thông điệp của pg có thể chứa host / user.
    console.error(`Lỗi: ${error.code ?? ''} ${String(error.message).replace(/postgres(ql)?:\/\/\S+/g, '<url>')}`);
    process.exitCode = 1;
  });
}
