export { AuthModule } from './auth.module.js';
export type { AuthModuleAsyncOptions } from './auth.module.js';
export type { AuthModuleOptions } from './auth.options.js';
export { resolveJwksUri } from './auth.options.js';
export { AuthGuard, extractBearerToken } from './auth.guard.js';
export { Public, Roles, CurrentUser } from './auth.decorators.js';
export { Role, AUTH_OPTIONS, JWT_KEY_RESOLVER } from './auth.constants.js';
export type { AuthenticatedUser } from './authenticated-user.js';
export { JwtVerifier, InvalidTokenError } from './jwt-verifier.service.js';
