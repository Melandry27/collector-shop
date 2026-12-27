import { INestApplication, RequestMethod, ValidationPipe } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';

export interface HttpOptions {
  /**
   * Préfixe des routes métier, par exemple `api/catalog`.
   * L'ALB route par chemin sans réécrire l'URL : le service doit donc répondre sous ce préfixe.
   */
  apiPrefix: string;
}

/** Routes techniques servies hors préfixe : sondes Kubernetes et collecte Prometheus. */
export const TECHNICAL_ROUTES = ['health', 'health/(.*)', 'metrics'];

/** En-têtes de sécurité de toutes les réponses des API (analyse OWASP ZAP, S4-02). */
export function securityHeaders(request: Request, response: Response, next: NextFunction): void {
  response.setHeader('X-Content-Type-Options', 'nosniff');
  response.setHeader('X-Frame-Options', 'DENY');
  response.setHeader('Referrer-Policy', 'no-referrer');
  // Réponse propre à un utilisateur : jamais conservée par un cache, partagé ou non.
  if (request.headers.authorization) {
    response.setHeader('Cache-Control', 'no-store');
  }
  next();
}

/** Réglages HTTP communs aux services NestJS. */
export function configureApp(app: INestApplication, options: HttpOptions): void {
  app.use(securityHeaders);
  app.setGlobalPrefix(options.apiPrefix, {
    exclude: TECHNICAL_ROUTES.map((path) => ({ path, method: RequestMethod.ALL })),
  });

  // Validation des corps et paramètres par les DTO (class-validator) : 400 { message: [...] } si invalide.
  // whitelist + forbidNonWhitelisted : un champ inattendu est refusé (pas d'affectation de masse).
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: false },
    }),
  );

  // Ne pas annoncer le framework utilisé (en-tête X-Powered-By d'Express).
  const httpAdapter = app.getHttpAdapter().getInstance() as { disable?: (setting: string) => void };
  httpAdapter.disable?.('x-powered-by');

  // Arrêt propre sur SIGTERM (Kubernetes) : fermeture des connexions avant la fin du pod.
  app.enableShutdownHooks();
}
