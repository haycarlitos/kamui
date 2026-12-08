# Built from backend/ as context, with the SDK sources as the extra context `sdk`:
#   docker build --build-context sdk=../../sdk -f src/services/api/Dockerfile .
# Kamui: an exact version, not a floating tag. Pin the digest too when the image is built for production.
FROM oven/bun:1.4.4
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY deployments.env ./
COPY src ./src
# Backend code imports the SDK sources by relative path (../../../../../sdk/src from
# /app/src/services/<area>/), which resolves to /sdk/src. They use the backend's dependencies.
COPY --from=sdk src /sdk/src
RUN ln -s /app/node_modules /sdk/node_modules && chmod -R a+rX /sdk
# Workspace files can be0600; release source (never runtime secrets) must be readable by bun.
RUN chmod -R a+rX /app/src && chmod a+r /app/package.json /app/deployments.env
# Kamui: the registry database lives here; the unprivileged user must own it.
RUN mkdir -p /app/data && chown bun:bun /app/data
# Kamui: not root. `bun` is the image's unprivileged user.
USER bun
CMD ["bun", "run", "service:api"]
