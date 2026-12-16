// src/__tests__/customerReference360.node.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildGmailComposeUrl, isValidEmailAddress } from '../utils/validation.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const panelPath = path.resolve(__dirname, '../features/customers/components/Customer360Panel.tsx');
const muiPath = path.resolve(__dirname, '../features/customers/components/CustomerMUI.tsx');
const drawerPath = path.resolve(__dirname, '../features/customers/components/CustomerDetailDrawer.tsx');

test('Step 1: Customer360Panel includes shared helpers, optional onViewFullProfile, and all 5 completed tabs', () => {
  const panel = fs.readFileSync(panelPath, 'utf8');

  assert.match(panel, /export function getPastelAvatarColors/);
  assert.match(panel, /function getOrderPiecesCount/);
  assert.match(panel, /function getOrderPaymentBreakdown/);
  assert.match(panel, /function getOrderItemsPreview/);
  assert.match(panel, /onViewFullProfile/);
  assert.match(panel, /Full Profile Details/);
  assert.match(panel, /activeTab === 'overview'/);
  assert.match(panel, /activeTab === 'orders'/);
  assert.match(panel, /activeTab === 'payments'/);
  assert.match(panel, /activeTab === 'complaints'/);
  assert.match(panel, /activeTab === 'membership'/);
  assert.match(panel, /Edit Notes &amp; Preferences/);
  assert.match(panel, /Anniversary \/ Special Occasion/);
});

test('Step 2: CustomerMUI unifies View, Edit, WhatsApp, Copy, Delete, and More actions across Grid, Cards, and 360 Drawer', () => {
  const mui = fs.readFileSync(muiPath, 'utf8');

  assert.match(mui, /field: 'actions'[\s\S]*?width: 164/);
  assert.match(mui, /No valid mobile number for WhatsApp/);
  assert.match(mui, /const paginatedCards = gridRows\.slice/);
  assert.match(mui, /aria-label="Customer card actions"/);
  assert.match(mui, /WhatsApp Chat/);
  assert.match(mui, /onViewFullProfile=\{\(c\) => \{/);
  assert.match(mui, /document\.execCommand\('copy'\)/);
  assert.match(mui, /Unable to copy customer details to clipboard/);
  assert.match(mui, /const \[isSaving, setIsSaving\] = useState\(false\)/);
  assert.match(mui, /isSubmitting=\{isSaving\}/);
  assert.match(mui, /targetObj\.customer_id \|\| targetObj\.customerId \|\| targetObj\.customer_code \|\| targetObj\.id/);
});

test('Step 2: CustomerDetailDrawer resets sectionTab to all when customer changes', () => {
  const drawer = fs.readFileSync(drawerPath, 'utf8');

  assert.match(drawer, /useEffect\(\(\) => \{\s*setSectionTab\('all'\);\s*\}, \[customer\?\.id, customer\?\.customer_id, customer\?\.customerId, open\]\)/);
});

test('Part 2 Steps 1-2: CustomerMUI and customerService support status filter, clamped pagination, and full profile field round-trip', () => {
  const mui = fs.readFileSync(muiPath, 'utf8');
  const servicePath = path.resolve(__dirname, '../services/customerService.ts');
  const service = fs.readFileSync(servicePath, 'utf8');

  assert.match(mui, /aria-label="Filter by customer status"/);
  assert.match(mui, /Inactive Only/);
  assert.match(mui, /formatCleanStaffNotes\(c\.internal_comments\)/);
  assert.match(mui, /if \(paginationModel\.page > maxGridPage\)/);
  assert.match(mui, /editingCustomer\?\.customerId \|\|\s*editingCustomer\?\.customer_id \|\|\s*editingCustomer\?\.customer_code/);

  assert.match(service, /special_occasion:\s*toNullableString\(profileItem\.special_occasion\)/);
  assert.match(service, /preference_notes:\s*row\.order_notes/);
  assert.match(service, /special_occasion:\s*row\.special_occasion/);
  assert.match(service, /const custId = formatCustomerId\(r\.customer_code \|\| r\.customer_id/);
});

test('Code Merge Step 2: CustomerManagement, POS/SideEditPanel staff IDs, and Customer 360 -> POS navigation', () => {
  const cmPath = path.resolve(__dirname, '../features/customers/components/CustomerManagement.tsx');
  const sideEditPath = path.resolve(__dirname, '../features/orders/components/SideEditPanel.tsx');
  const posPath = path.resolve(__dirname, '../features/orders/components/POSModule.tsx');
  const appPath = path.resolve(__dirname, '../App.tsx');

  const cm = fs.readFileSync(cmPath, 'utf8');
  const sideEdit = fs.readFileSync(sideEditPath, 'utf8');
  const pos = fs.readFileSync(posPath, 'utf8');
  const panel = fs.readFileSync(panelPath, 'utf8');
  const mui = fs.readFileSync(muiPath, 'utf8');
  const app = fs.readFileSync(appPath, 'utf8');

  // CustomerManagement.jsx: ID resolution, isSaving guard, clipboard fallback, WhatsApp quick action
  assert.match(cm, /const \[isSaving, setIsSaving\] = useState\(false\)/);
  assert.match(cm, /isSubmitting=\{isSaving\}/);
  assert.match(cm, /editingCustomer\?\.customerId \|\|\s*editingCustomer\?\.customer_id \|\|\s*editingCustomer\?\.customer_code/);
  assert.match(cm, /targetObj\.customer_id \|\| targetObj\.customerId \|\| targetObj\.customer_code \|\| targetObj\.id/);
  assert.match(cm, /document\.execCommand\('copy'\)/);
  assert.match(cm, /wa\.me/);
  assert.match(cm, /buildGmailComposeUrl/);
  assert.match(cm, /isValidEmailAddress/);
  assert.match(cm, /Invalid email address/);
  assert.equal(isValidEmailAddress('test'), false);
  assert.equal(isValidEmailAddress('ganesh@gmail.com'), true);
  const gmailUrl = buildGmailComposeUrl('ganesh@gmail.com', { custId: 'CUST-00059', name: 'ganesh' });
  assert.match(gmailUrl, /^https:\/\/mail\.google\.com\/mail\/\?/);
  assert.match(gmailUrl, /view=cm/);
  assert.match(gmailUrl, /to=ganesh%40gmail\.com/);

  // SideEditPanel.jsx & POSModule.jsx: attend_staff_id & assigned_pickup_person_id persistence
  assert.match(sideEdit, /attend_staff_id:\s*attendStaffId \|\| null/);
  assert.match(sideEdit, /assigned_pickup_person_id:\s*assignedPickupPersonId \|\| null/);
  assert.match(pos, /attend_staff_id:\s*editFormData\.attend_staff_id \|\| null/);
  assert.match(pos, /assigned_pickup_person_id:\s*driverId/);

  // Customer360Panel -> CustomerMUI -> App.jsx POS navigation hooks
  assert.match(panel, /onCreateOrder/);
  assert.match(panel, /onOpenOrder/);
  assert.match(panel, /New Order in POS/);
  assert.match(mui, /onCreateOrder=\{onCreateOrderForCustomer \? \(c\) => \{[\s\S]*?onCreateOrderForCustomer\(c\);/);
  assert.match(mui, /onOpenOrder=\{onOpenOrderInPos \? \(ord\) => \{[\s\S]*?onOpenOrderInPos\(ord\);/);
  assert.match(app, /onCreateOrderForCustomer=\{\(\) => \{/);
  assert.match(app, /onOpenOrderInPos=\{\(ord\) => \{/);
});

test('Customer Reference Enhancements: Advanced filters, duplicate prevention, unsaved warning, CSV export, and retry banner', () => {
  const mui = fs.readFileSync(muiPath, 'utf8');

  assert.match(mui, /aria-label="Filter by customer type"/);
  assert.match(mui, /aria-label="Filter by service zone"/);
  assert.match(mui, /aria-label="Filter by registration date"/);
  assert.match(mui, /findDuplicateCustomer/);
  assert.match(mui, /View Existing/);
  assert.match(mui, /Discard Unsaved Changes\?/);
  assert.match(mui, /Export CSV/);
  assert.match(mui, /handleExportCsv/);
  assert.match(mui, /\{loadError && \(/);
});
