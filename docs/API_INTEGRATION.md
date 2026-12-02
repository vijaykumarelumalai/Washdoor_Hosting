# API_INTEGRATION.md - Washdoor Live Project

## 1. Spring Boot REST API

- Client wrapper: `src/services/apiClient.ts` (exposes `apiClient.get/post/put/patch/delete` and
  `apiRequest`).
- Base URL resolution: `src/config/apiConfig.ts`.
  - Default: `/api/v1`.
  - Configurable via `VITE_API_BASE_URL`.
  - Dev proxy: `vite.config.ts` proxies `/api` to `http://localhost:8080`.
- Auth endpoints (relative to base URL):
  - `POST /auth/login`
  - `POST /auth/refresh-token`
  - `POST /auth/logout`
  - `GET /auth/me`
- Authentication: bearer access token attached by `apiClient` when `auth` is enabled. A refresh
  handler and unauthorized handler can be registered through `setApiRefreshHandler` and
  `setApiUnauthorizedHandler`.
- Errors: `apiClient` produces a typed `ApiError` (status, data, userMessage). Callers preserve the
  existing user-facing messaging.

### Service modules
- `src/services/authService.ts` - login, refresh, logout, current user.
- `src/services/customerService.ts` - customers, orders (`customer_works`), garment/staff/payment data.
- `src/services/storeSettingsService.ts` - store settings and branding.
- `src/services/serviceTypeService.ts` - service types/catalog.
- `src/services/notificationTemplateService.ts` - notification templates and dispatch.
- `src/services/auditService.ts`, `src/services/exportService.ts` - audit recording and export.
- `src/services/columnPreferenceService.ts`, `ordersV2ColumnPreferenceService.ts` - column prefs.

## 2. Supabase Integration

- Clients: `src/lib/supabaseClient.ts`, `src/lib/supabase.ts`, `src/supabaseClient.ts`.
- Credentials: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` (with `REACT_APP_*` fallbacks).
- Supabase is a prototype/operational database accessed through services. The verified tables
  include:

```
customer_works              customers                   notification_logs
notification_templates      washdoor_audit_logs         washdoor_brand_history
washdoor_customer_addresses washdoor_customer_messages  washdoor_factory_orders
washdoor_garment_cards      washdoor_garment_inspections washdoor_garment_photos
washdoor_held_orders        washdoor_live_status_actions washdoor_order_items
washdoor_order_notes        washdoor_orders_master      washdoor_payment_ledger
washdoor_pickup_delivery_master washdoor_pickup_delivery_schedules washdoor_products
washdoor_staff_master       washdoor_status_history     washdoor_store_settings
```

## 3. Component-to-API Mapping (representative)

| UI | Service | Backend |
| :-- | :------ | :------ |
| `LoginScreen.tsx`, `AuthContext` | `authService.ts` | Spring Boot `/auth/*` |
| `POSModule.tsx`, `DashboardModule.tsx` | `customerService.ts` | Supabase `customer_works`, `washdoor_orders_master` |
| `CustomerManagement.tsx`, `CustomerMUI.tsx` | `customerService.ts` | Supabase `customers`, addresses |
| `SettingsModule.tsx` | `storeSettingsService.ts` | Supabase `washdoor_store_settings` |
| `TemplateManagementSection.tsx` | `notificationTemplateService.ts` | `notification_templates`, `notification_logs` |
| `AuditLogModule.tsx` | `auditService.ts` | `washdoor_audit_logs` |

## 4. Contract Rules

- Do not change endpoints, payloads, response shapes, headers, tokens, timeouts or retry behavior
  during refactoring.
- Keep database column names and field casing exactly as consumed today.
