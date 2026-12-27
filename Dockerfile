# The console: the built pages and serve/.
# No shell and no system in the result. Run it with a read-only root file system: it writes nothing.
FROM docker.io/library/node:22-alpine@sha256:83d923b3c7447fd998cbada9d918d67f64efc7375a104f4ce681f0e8cd496400 AS pages
WORKDIR /src
COPY . .
RUN npm ci && npm run build

FROM docker.io/library/golang:1.27.5-alpine@sha256:8a75a689dd0c842764e6df05ff6d8a06fd2c2824f3668352f747bef28e6b39fa AS program
WORKDIR /src
COPY serve/ .
RUN CGO_ENABLED=0 go build -trimpath -ldflags="-s -w" -o /serve .

FROM scratch
LABEL org.opencontainers.image.licenses="Apache-2.0"
COPY --from=program /serve /serve
COPY --from=pages /src/apps/console/dist /files
COPY --from=pages /src/dist-mail /mail
USER 65532:65532
EXPOSE 8080 8081
# The deployment adds -odin=<internal address of Odin>.
ENTRYPOINT ["/serve", "-files=/files", "-base=/console/", "-mail=/mail"]
