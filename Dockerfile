# syntax=docker/dockerfile:1
# OpenPiston — image multi-architecture (linux/amd64, linux/arm64).
# Aucune dépendance native côté Node : l'étape de construction tourne sur l'architecture de la machine
# qui construit, le résultat (JS + fichiers statiques) est identique pour toutes les cibles.
# L'image finale contient pdfLaTeX (TeX Live de Debian) pour l'éditeur de CV et de lettres : aucun téléchargement
# à la compilation.

ARG IMAGE_NODE=node:22-bookworm-slim

FROM --platform=$BUILDPLATFORM ${IMAGE_NODE} AS construction
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build && npm prune --omit=dev --no-audit --no-fund

FROM ${IMAGE_NODE}
# TeX Live : les paquets utilisés par les CV et lettres du dépôt (geometry, babel-french, hyperref, enumitem,
# titlesec, marvosym, fancyhdr…), et les polices vectorielles cm-super / Latin Modern (sans elles,
# \usepackage[T1]{fontenc} donne des polices bitmap floues). Sans documentation.
RUN printf 'path-exclude=/usr/share/doc/*\npath-exclude=/usr/share/man/*\npath-exclude=/usr/share/info/*\npath-exclude=/usr/share/texlive/texmf-dist/doc/*\n' > /etc/dpkg/dpkg.cfg.d/sans-doc \
 && apt-get update \
 && apt-get install -y --no-install-recommends git ca-certificates \
      texlive-latex-base texlive-latex-recommended texlive-latex-extra texlive-fonts-recommended \
      texlive-lang-french cm-super lmodern \
 && rm -rf /var/lib/apt/lists/*
# /repo, /data, 0.0.0.0 et 8080 sont les valeurs par défaut du code : pas de variable ici, pour qu'une
# ancienne variable VEILLE_… d'un compose existant ne soit pas masquée par une valeur de l'image.
ENV NODE_ENV=production \
    HOME=/tmp \
    NPM_CONFIG_UPDATE_NOTIFIER=false
WORKDIR /app
COPY --from=construction /app/package.json ./
COPY --from=construction /app/node_modules ./node_modules
COPY --from=construction /app/dist ./dist
# Points de montage appartenant à `node` : un volume Docker neuf en hérite, le conteneur peut y cloner le dépôt.
RUN mkdir -p /repo /data && chown node:node /repo /data
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s \
  CMD ["node", "-e", "fetch('http://127.0.0.1:8080/api/session').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "dist/server.mjs"]
