# API Reference

Base URL: `http://localhost:5001/api` (backend). All routes except `/auth/login`,
`/auth/register` and the AI-service webhooks require `Authorization: Bearer <token>`.

## Auth
- `POST /auth/register` — { name, email, password, role? }
- `POST /auth/login` — { email, password } → { token, user }
- `GET /auth/me`

## Cameras
- `GET /cameras` — list all registered cameras (also used by ai-service at startup)
- `GET /cameras/:id`
- `GET /cameras/:id/status` — live RTSP health, proxied from ai-service
- `POST /cameras` — register a single camera { nvrId, name, channelNo, location, zone, function }
- `POST /cameras/bulk-register` — { nvrId, totalChannels, functionMap } — registers/updates
  all NVR channels in one call (used for your 20+ CP Plus channels)
- `PUT /cameras/:id`
- `DELETE /cameras/:id`

## Inventory
- `GET /inventory/products`
- `POST /inventory/products` — { sku, name, barcode, quantity, reorderAt }
- `PUT /inventory/products/:id`
- `GET /inventory/scans?cameraId=&barcode=&from=&to=&page=&limit=`
- `POST /inventory/scans` *(AI-service only, `X-AI-Service-Key` header)* — { cameraId,
  direction, detections: [{barcode, symbology, confidence}], imagePath }

## Alerts
- `GET /alerts?resolved=&type=&page=&limit=`
- `PUT /alerts/:id/resolve`
- `POST /alerts` *(AI-service only)* — { cameraId, type, severity, message, zone, imagePath }

## Vision (AI-service webhooks)
- `POST /vision/ocr` *(AI-service only)* — { cameraId, text, fieldType, imagePath, confidence }

## Reports
- `GET /reports/summary`
- `GET /reports/scan-throughput`
- `GET /reports/alerts-breakdown`

## Users (ADMIN only)
- `GET /users`, `GET /users/:id`, `PUT /users/:id`, `DELETE /users/:id`

---

## AI service (`http://localhost:8000`)

- `GET /health`
- `POST /api/cameras/start` — { cameraId, channelNo, function }
- `POST /api/cameras/{id}/stop`
- `GET /api/cameras/{id}/status`
- `GET /api/cameras/{id}/snapshot.jpg` — single current frame
- `GET /api/cameras/{id}/stream.mjpg` — live MJPEG stream for the dashboard
- `POST /api/barcode/scan-image` — multipart file upload, debug/test barcode decoding
- `POST /api/ocr/read-image` — multipart file upload, debug/test OCR
- `POST /api/zones/register` — { cameraId, zoneName, points } — restricted-area polygon
- `GET /api/zones/{cameraId}`
