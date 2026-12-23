// API công khai của bounded context Identity. Module khác chỉ import từ file này,
// không import trực tiếp các file bên trong identity/.
export {
  CurrentAuth,
  Public,
  RequirePermissions,
  Roles,
} from './auth/auth.decorators.js';
export { RequireDemoVerification } from './auth/demo-verification.guard.js';
export { PublicFormRateLimit } from './auth/rate-limit.js';
export type { AuthContext } from './auth/authentication.service.js';
export { AuthError } from './shared/auth-error.js';
export { Clock } from './shared/clock.js';
export { IdentityModule } from './identity.module.js';
export { STAFF_ROLE_CODES, type StaffMember, UserDirectory, type UserSummary } from './users/user-directory.js';
export type { RoleCode } from './roles/role-codes.js';
