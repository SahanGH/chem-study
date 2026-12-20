# Runs the browser tests on the same kind of Linux as GitHub's runner, so a
# width test that passes here also passes there. The tag must equal the
# @playwright/test version in package-lock.json (tests/unit/e2e-docker.test.ts
# checks this).
FROM mcr.microsoft.com/playwright:v1.65.0-noble

WORKDIR /app

# Dependencies first: this layer is reused until package.json or
# package-lock.json changes.
COPY package.json package-lock.json ./
RUN npm ci

COPY . .

CMD ["npx", "playwright", "test"]
