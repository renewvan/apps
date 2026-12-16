# Built from the workspace root, so the shared packages/ are in the context:
#   docker build -f notifier/Dockerfile .
# The bundle is plain JS, identical for every target arch, so the build stage runs on the builder's
# native platform (no QEMU) and only the Node stage is produced per-arch.
FROM --platform=$BUILDPLATFORM ghcr.io/voidzero-dev/vite-plus:1.5.1 AS build

WORKDIR /app
COPY --chown=vp:vp package.json pnpm-lock.yaml pnpm-workspace.yaml .pnpmfile.cjs .node-version ./
COPY --chown=vp:vp notifier/package.json notifier/
COPY --chown=vp:vp packages/ packages/
RUN vp install --frozen-lockfile --ignore-scripts --filter notifier... --filter renewvan-apps
COPY --chown=vp:vp notifier/ notifier/
WORKDIR /app/notifier
# Type-checks, then bundles src/main.ts and every dependency into dist/main.js.
RUN vp run build

# Pinned by digest, resolved 2026-12-16 for node:22-alpine (the .node-version line).
FROM node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400
COPY --from=build /app/notifier/dist/main.js /app/main.js
# The state file (the alerts already pushed) lives on a volume mounted here.
RUN mkdir /data && chown node:node /data
USER node
ENV NODE_ENV=production
CMD ["node", "/app/main.js"]
