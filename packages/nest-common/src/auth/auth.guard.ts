import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY, ROLES_KEY } from './auth.constants.js';
import type { AuthenticatedUser } from './authenticated-user.js';
import { InvalidTokenError, JwtVerifier } from './jwt-verifier.service.js';

interface RequestWithUser {
  headers: Record<string, string | string[] | undefined>;
  user?: AuthenticatedUser;
}

/**
 * Guard global (enregistré par AuthModule) :
 * - route @Public() : accès libre ; un jeton valide éventuel est tout de même lu ;
 * - sinon : jeton Bearer obligatoire et valide (401), puis rôle requis par @Roles() (403).
 * Les messages d'erreur restent génériques : ils ne disent pas pourquoi le jeton est refusé.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly verifier: JwtVerifier,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') {
      return true;
    }
    const targets = [context.getHandler(), context.getClass()];
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets) ?? false;
    const request = context.switchToHttp().getRequest<RequestWithUser>();
    const token = extractBearerToken(request.headers.authorization);

    if (isPublic) {
      if (token) {
        request.user = await this.verifier.verify(token).catch(() => undefined);
      }
      return true;
    }

    if (!token) {
      throw new UnauthorizedException('Authentification requise');
    }
    try {
      request.user = await this.verifier.verify(token);
    } catch (error) {
      if (error instanceof InvalidTokenError) {
        throw new UnauthorizedException('Jeton invalide ou expiré');
      }
      throw error;
    }

    const requiredRoles = this.reflector.getAllAndOverride<string[]>(ROLES_KEY, targets) ?? [];
    if (requiredRoles.length > 0 && !requiredRoles.some((role) => request.user?.roles.includes(role))) {
      throw new ForbiddenException('Droits insuffisants');
    }
    return true;
  }
}

export function extractBearerToken(header: string | string[] | undefined): string | undefined {
  const value = Array.isArray(header) ? header[0] : header;
  const match = value?.match(/^Bearer\s+(\S+)$/i);
  return match?.[1];
}
