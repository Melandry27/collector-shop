import { createParamDecorator, ExecutionContext, SetMetadata, UnauthorizedException } from '@nestjs/common';
import { IS_PUBLIC_KEY, Role, ROLES_KEY } from './auth.constants.js';
import type { AuthenticatedUser } from './authenticated-user.js';

/** Route accessible sans jeton (catalogue public, sondes, métriques). */
export const Public = (): MethodDecorator & ClassDecorator => SetMetadata(IS_PUBLIC_KEY, true);

/** Route réservée aux porteurs d'au moins un des rôles indiqués (sinon 403). */
export const Roles = (...roles: Role[]): MethodDecorator & ClassDecorator => SetMetadata(ROLES_KEY, roles);

/** Injecte l'utilisateur authentifié, extrait du jeton par le guard. */
export const CurrentUser = createParamDecorator((_data: unknown, context: ExecutionContext): AuthenticatedUser => {
  const request = context.switchToHttp().getRequest<{ user?: AuthenticatedUser }>();
  if (!request.user) {
    // Ne doit pas arriver : le guard global refuse toute requête non authentifiée sur une route protégée.
    throw new UnauthorizedException();
  }
  return request.user;
});
