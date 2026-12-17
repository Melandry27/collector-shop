-- Une base par service (exécuté par l'image postgres au premier démarrage, volume vide uniquement).
-- Sur un volume déjà initialisé : docker compose down -v, ou créer les bases à la main avec psql.
CREATE DATABASE catalog;
CREATE DATABASE notification;
