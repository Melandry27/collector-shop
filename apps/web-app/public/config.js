// Configuration du serveur de développement Vite. En conteneur, ce fichier est remplacé
// par la réponse de nginx générée à partir des variables d'environnement (docker/default.conf.template).
// En local, Keycloak est servi à la racine du port 8080 (docker compose up -d keycloak).
window.__APP_CONFIG__ = { keycloakUrl: 'http://localhost:8080' };
