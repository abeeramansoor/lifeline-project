# Development notes

## Cloud checkout

The cloud environment mounts the GitHub checkout at `/workspace/LifeDrop`. The project files live at that checkout root, which is also accessible at `/workspace/blood-donation-app` on the setup machine. Use the existing checkout in new cloud tasks.

## Phase 0 file placement

- `client/src/api/api.js` makes same-origin requests and handles JSON errors.
- `client/src/routes/AppRoutes.jsx`, `client/src/layouts/PublicLayout.jsx`, and `client/src/pages/HealthPage.jsx` render the development status and a fallback route.
- `server/src/config/` validates boot settings and connects to MongoDB.
- `server/src/routes/healthRoutes.js` and `server/src/controllers/healthController.js` expose the database readiness check.
- `server/src/middleware/errorHandler.js` returns JSON errors without exposing internals.
- `server/tests/health.test.js` exercises the health endpoint with a real MongoDB connection and verifies the unavailable response.

The full target layout and feature sequencing are in [ARCHITECTURE.md](../ARCHITECTURE.md).

## Database data

Use synthetic development data only. Keep MongoDB bound to loopback and keep its data directory outside the checkout. The health check pings MongoDB without writing data. Registration tests create and clean up a uniquely named database on the configured MongoDB instance.

## Restart MongoDB on this cloud machine

Official MongoDB download hosts were unavailable through the cloud proxy. Setup extracted the Community Server 8.0.40 binary from the verified official Docker image. The database itself runs as a local process. The binary, log, and data directory live under `/workspace/scratch/lifedrop-mongo`.

If MongoDB is already listening on port 27017, reuse it. Otherwise start the prepared binary.

```sh
mongo_dir=/workspace/scratch/lifedrop-mongo
mkdir -p "$mongo_dir/data"
"$mongo_dir/bin/mongod" --bind_ip 127.0.0.1 --port 27017 \
  --dbpath "$mongo_dir/data" --logpath "$mongo_dir/mongod.log" --logappend --fork
```

Then start Express and Vite using the commands in [README.md](../README.md) and check `/api/health` through Vite.
