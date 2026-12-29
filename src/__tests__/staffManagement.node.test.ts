/// <reference types="node" />

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  cleanPhoneInput,
  isValidMobile10,
  sanitizeNumericAmountInput,
  validateBankAccountNo,
  validateEsiNumber,
  validateIfscCode,
  validateUanNumber,
  validateUpiAddress,
} from '../features/staff-management/staffValidation.ts';
import { translations, SUPPORTED_LANGUAGES } from '../i18n/translations.ts';

const root = process.cwd();
const staffDir = path.join(root, 'src', 'features', 'staff-management');

test('StaffDashboard removes the marked filter bar while list pages keep unified filter bars', () => {
  const dashboardSrc = fs.readFileSync(path.join(staffDir, 'StaffDashboard.tsx'), 'utf8');
  assert.doesNotMatch(dashboardSrc, /calc\(100vh - 180px\)/, 'StaffDashboard.tsx should not use cramped viewport wrapper');
  assert.doesNotMatch(dashboardSrc, /staff-filter-bar/, 'StaffDashboard.tsx should not render the removed filter bar');

  for (const file of ['EmployeesPage.tsx', 'DocumentsPage.tsx', 'PerformancePage.tsx', 'AuditPage.tsx']) {
    const src = fs.readFileSync(path.join(staffDir, file), 'utf8');
    assert.doesNotMatch(src, /calc\(100vh - 180px\)/, `${file} should not use cramped viewport wrapper`);
    assert.match(src, /staff-filter-bar/, `${file} should use unified Staff Management filter bar`);
  }
});

test('EmployeeForm requires Mobile Number and highlights necessary fields as bold', () => {
  const formSrc = fs.readFileSync(path.join(staffDir, 'EmployeeForm.tsx'), 'utf8');
  assert.match(formSrc, /Mobile number is required\./, 'Mobile Number must be validated as required');
  assert.match(formSrc, /<StaffFld label="Mobile Number" required>/, 'Mobile Number must be marked required');
  assert.match(formSrc, /<StaffFld label="Employee ID" required>/);
  assert.match(formSrc, /<StaffFld label="Full Name" required>/);
  assert.match(formSrc, /<StaffFld label="Department" required>/);
  assert.match(formSrc, /<StaffFld label="Role" required>/);
  assert.match(formSrc, /<StaffFld label="Branch" required>/);
  assert.match(formSrc, /<StaffFld label=\{`Salary Amount \(\$\{currencySymbol\}\)`\} required>/);
  assert.match(formSrc, /att-fld\$\{required \? ' is-req' : ''\}/, 'Required fields apply bold .is-req styling');
  assert.match(formSrc, /className="cancel"/, 'Modal footer uses unified cancel button');
  assert.match(formSrc, /<Icon name="upload" size=\{13\} \/>/, 'Document upload buttons use upload icon');
  assert.doesNotMatch(formSrc, /<Icon name="download"/, 'EmployeeForm should not use download icon for document upload');
  assert.match(formSrc, /REQUIRED_DOC_KEYS/, 'EmployeeForm validates required documents before submit');
  assert.match(formSrc, /staff-doc-card\$\{docErr \? ' is-invalid' : ''\}/, 'Missing required doc cards highlight as invalid');
});

test('staff.css and Staff Management modals unify Cancel buttons, dropdown chevrons, option values, and required bold labels', () => {
  const css = fs.readFileSync(path.join(staffDir, 'staff.css'), 'utf8');
  assert.match(css, /\.att\.staff-root \.att-fld\.is-req > span[\s\S]*?font-weight:\s*700 !important/);
  assert.match(css, /\.att\.staff-root\.staff-root\.staff-root select[\s\S]*?background-image:\s*url\("data:image\/svg\+xml/);
  assert.match(css, /\.att\.staff-root\.staff-root\.staff-root select\.is-placeholder/);
  assert.match(css, /\.att\.staff-root\.staff-root\.staff-root select option/);
  assert.match(css, /\.att\.staff-root\.staff-root\.staff-root button\.cancel/);
  assert.match(css, /\.att\.staff-root\.staff-root\.staff-root button\.mini\.cancel/);

  for (const file of ['EmployeesPage.tsx', 'SalaryPage.tsx', 'OrganizationPage.tsx', 'PerformancePage.tsx']) {
    const src = fs.readFileSync(path.join(staffDir, file), 'utf8');
    assert.match(src, /className="cancel"/, `${file} modal footer should use consistent .cancel button`);
  }
});

test('EmployeesPage and DocumentsPage include streamlined filters and Employees list shows exact requested columns', () => {
  const empSrc = fs.readFileSync(path.join(staffDir, 'EmployeesPage.tsx'), 'utf8');
  assert.match(empSrc, /t\('staff_col_employee',\s*'Employee'\)[\s\S]*?t\('staff_col_branch',\s*'Branch'\)[\s\S]*?t\('staff_col_designation',\s*'Designation'\)[\s\S]*?t\('staff_col_department',\s*'Department'\)[\s\S]*?t\('staff_col_salary_type',\s*'Salary & Type'\)[\s\S]*?t\('staff_col_status',\s*'Status'\)[\s\S]*?t\('staff_col_action',\s*'Action'\)/);
  assert.match(empSrc, /aria-label="Filter by branch"/);
  assert.match(empSrc, /aria-label="Filter by salary type"/);
  assert.doesNotMatch(empSrc, /aria-label="Filter by department"/);
  assert.doesNotMatch(empSrc, /aria-label="Filter by shift"/);
  assert.doesNotMatch(empSrc, /aria-label="Filter by employment type"/);
  assert.doesNotMatch(empSrc, /aria-label="Filter by status"/);
  assert.doesNotMatch(empSrc, /staff-count-pill/);
  assert.doesNotMatch(empSrc, /staff_clear/);
  assert.doesNotMatch(empSrc, /Name, ID, or phone/);
  assert.match(empSrc, /t\('staff_ph_search_emp',\s*'Name or ID\.\.\.'\)/);
  assert.match(empSrc, /staff-filter-pill/);

  const docSrc = fs.readFileSync(path.join(staffDir, 'DocumentsPage.tsx'), 'utf8');
  assert.match(docSrc, /aria-label="Filter by document type"/);
  assert.match(docSrc, /aria-label="Filter by department"/);
  assert.match(docSrc, /aria-label="Filter by branch"/);
  assert.doesNotMatch(docSrc, /aria-label="Filter by status"/);
  assert.match(docSrc, /staff-filter-pill/);
});

test('staff.css covers desktop, laptop, tablet, and mobile responsive breakpoints cleanly', () => {
  const css = fs.readFileSync(path.join(staffDir, 'staff.css'), 'utf8');
  assert.match(css, /@media \(max-width: 1180px\)/);
  assert.match(css, /@media \(max-width: 900px\)/);
  assert.match(css, /@media \(max-width: 640px\)/);
  assert.match(css, /@media \(max-width: 520px\)/);
  assert.match(css, /@media \(max-width: 460px\)/);
  assert.match(css, /\.att\.staff-root \.att-modal\s*\{[\s\S]*?display:\s*flex/);
  assert.match(css, /\.att\.staff-root \.staff-org-search-actions/);
  assert.match(css, /\.att\.staff-root \.staff-split > \.att-card > \.staff-split-body/);
});

test('All active module paginations match the unified Orders & POS Reference layout except PayrollPage', () => {
  const attUi = fs.readFileSync(path.join(root, 'src', 'features', 'attendance', 'attendanceUi.tsx'), 'utf8');
  assert.match(attUi, /Rows per page:/);
  assert.match(attUi, /aria-label="First page"/);
  assert.match(attUi, /aria-label="Previous page"/);
  assert.match(attUi, /aria-label="Next page"/);
  assert.match(attUi, /aria-label="Last page"/);

  const pager = fs.readFileSync(path.join(staffDir, 'Pager.tsx'), 'utf8');
  assert.match(pager, /Rows per page:/);
  assert.match(pager, /aria-label="First page"/);
  assert.match(pager, /aria-label="Last page"/);

  const pagBar = fs.readFileSync(path.join(root, 'src', 'features', 'orders', 'components', 'pos', 'PaginationBar.tsx'), 'utf8');
  assert.match(pagBar, /Rows per page:/);
  assert.match(pagBar, /aria-label="First page"/);
  assert.match(pagBar, /aria-label="Last page"/);

  const posMod = fs.readFileSync(path.join(root, 'src', 'features', 'orders', 'components', 'POSModule.tsx'), 'utf8');
  assert.match(posMod, /Rows per page:/);
  assert.match(posMod, /aria-label="First page"/);

  const custMgmt = fs.readFileSync(path.join(root, 'src', 'features', 'customers', 'components', 'CustomerManagement.tsx'), 'utf8');
  assert.match(custMgmt, /Rows per page:/);
  assert.match(custMgmt, /aria-label="First page"/);

  const custMui = fs.readFileSync(path.join(root, 'src', 'features', 'customers', 'components', 'CustomerMUI.tsx'), 'utf8');
  assert.match(custMui, /Rows per page:/);
  assert.match(custMui, /FirstPageIcon/);
  assert.match(custMui, /LastPageIcon/);

  const payroll = fs.readFileSync(path.join(root, 'src', 'features', 'payroll', 'PayrollPage.tsx'), 'utf8');
  assert.match(payroll, /pay-pager/);
  assert.match(payroll, /Rows per page:/);
});

test('Add, View, and Edit Employee dialogs share the exact same dialog box size', () => {
  const formSrc = fs.readFileSync(path.join(staffDir, 'EmployeeForm.tsx'), 'utf8');
  const empSrc = fs.readFileSync(path.join(staffDir, 'EmployeesPage.tsx'), 'utf8');
  const css = fs.readFileSync(path.join(staffDir, 'staff.css'), 'utf8');

  assert.match(formSrc, /className="att-modal staff-emp-modal staff-emp-dialog"/);
  assert.match(empSrc, /className="att-modal staff-emp-modal staff-emp-dialog"/);
  assert.match(css, /\.att-modal\.staff-emp-modal\.staff-emp-dialog\s*\{[\s\S]*?width:\s*min\(880px,\s*96vw\)/);
  assert.match(css, /\.att-modal\.staff-emp-modal\.staff-emp-dialog\s*\{[\s\S]*?height:\s*min\(820px,\s*calc\(100dvh - 44px\)\)/);
});

test('View Employee dialog renders colorful hero, KPI summary tiles, and color-coded sections', () => {
  const empSrc = fs.readFileSync(path.join(staffDir, 'EmployeesPage.tsx'), 'utf8');
  const vpSrc = fs.readFileSync(path.join(staffDir, 'EmployeeViewProfile.tsx'), 'utf8');
  const css = fs.readFileSync(path.join(staffDir, 'staff.css'), 'utf8');

  assert.match(empSrc, /<EmployeeViewProfile/);
  assert.doesNotMatch(empSrc, /staff-detail-grid/);
  assert.match(vpSrc, /staff-vp-hero/);
  assert.match(vpSrc, /staff-vp-kpis/);
  assert.match(vpSrc, /accent-blue/);
  assert.match(vpSrc, /accent-teal/);
  assert.match(vpSrc, /accent-emerald/);
  assert.match(vpSrc, /accent-violet/);
  assert.match(css, /\.staff-vp-hero\s*\{/);
  assert.match(css, /\.staff-vp-kpis\s*\{/);
  assert.match(css, /\.staff-vp-sections\s*\{/);
  assert.doesNotMatch(css, /\.staff-vp-[\s\S]{0,160}var\(--bd\)/);
});

test('Staff Management data grid tables and ReportsPage include crisp grid framing, badges, and row filtering', () => {
  const repSrc = fs.readFileSync(path.join(staffDir, 'ReportsPage.tsx'), 'utf8');
  const css = fs.readFileSync(path.join(staffDir, 'staff.css'), 'utf8');

  assert.match(repSrc, /staff-rep-toolbar/);
  assert.match(repSrc, /staff-rep-search/);
  assert.match(repSrc, /staff-grid-badge/);
  assert.match(repSrc, /staff-grid-code/);
  assert.match(repSrc, /staff-grid-progress/);
  assert.match(css, /\.att\.staff-root \.att-tbl-wrap \.att-scroll/);
  assert.match(css, /\.att\.staff-root \.att-tbl-wrap thead th/);
  assert.match(css, /\.att\.staff-root \.att-tbl-wrap tbody tr:nth-child\(even\) td/);
});

test('All Staff Management dropdowns use viewport-safe StaffSelect instead of native select', () => {
  const selectSrc = fs.readFileSync(path.join(staffDir, 'StaffSelect.tsx'), 'utf8');
  assert.match(selectSrc, /vw - pad \* 2/);
  assert.match(selectSrc, /longestLabelW/);
  assert.match(selectSrc, /createPortal/);

  for (const file of ['EmployeesPage.tsx', 'DocumentsPage.tsx', 'EmployeeForm.tsx', 'OrganizationPage.tsx', 'SalaryPage.tsx', 'PerformancePage.tsx', 'AuditPage.tsx', 'Pager.tsx']) {
    const src = fs.readFileSync(path.join(staffDir, file), 'utf8');
    assert.match(src, /StaffSelect/, `${file} should use StaffSelect`);
    assert.doesNotMatch(src, /<select[\s>]/, `${file} should not render raw native <select>`);
  }

  const attUi = fs.readFileSync(path.join(root, 'src', 'features', 'attendance', 'attendanceUi.tsx'), 'utf8');
  assert.match(attUi, /function PagSelect/, 'Tbl pagination should use viewport-safe PagSelect');
  assert.doesNotMatch(attUi, /<select[^>]*att-pag-select/, 'attendanceUi.tsx Tbl should not render raw native <select>');
});

test('staffValidation enforces phone normalization, UAN/ESI, bank, and UPI rules', () => {
  assert.equal(cleanPhoneInput('+91 98765 43210'), '9876543210');
  assert.equal(cleanPhoneInput('09876543210'), '9876543210');
  assert.equal(isValidMobile10('9876543210'), true);
  assert.equal(isValidMobile10('0000000000'), false);
  assert.equal(validateBankAccountNo('12345678'), 'Account number must be 9 to 18 digits.');
  assert.equal(validateBankAccountNo('123456789012'), '');
  assert.equal(validateIfscCode('SBIN0001234'), '');
  assert.notEqual(validateIfscCode('INVALID'), '');
  assert.equal(validateUpiAddress('washdoor@sbi'), '');
  assert.notEqual(validateUpiAddress('washdoor'), '');
  assert.notEqual(validateUanNumber('', 'Yes'), '');
  assert.equal(validateUanNumber('100123456789', 'Yes'), '');
  assert.notEqual(validateEsiNumber('', 'Yes'), '');
  assert.equal(validateEsiNumber('3100012345', 'Yes'), '');
  assert.equal(sanitizeNumericAmountInput('012'), '12');
  assert.equal(sanitizeNumericAmountInput('00'), '0');
  assert.equal(sanitizeNumericAmountInput('0'), '0');
  assert.equal(sanitizeNumericAmountInput('0.5'), '0.5');
  assert.equal(sanitizeNumericAmountInput('.5'), '0.5');
  assert.equal(sanitizeNumericAmountInput('0012.34'), '12.34');
  assert.equal(sanitizeNumericAmountInput('abc'), '');
});

test('Staff Management integrates live App currency and all 9 i18n languages', () => {
  const appSrc = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8');
  assert.match(appSrc, /<StaffManagementPage[\s\S]*?currencySymbol=\{currentCurrency\?\.symbol \|\| '₹'\}/);
  assert.match(appSrc, /<StaffManagementPage[\s\S]*?currencyCode=\{currentCurrency\?\.code \|\| 'IN'\}/);

  const staffKeys = [
    'staff_title',
    'staff_nav_dashboard',
    'staff_nav_employees',
    'staff_nav_documents',
    'staff_nav_organization',
    'staff_nav_salary',
    'staff_nav_performance',
    'staff_nav_reports',
    'staff_nav_audit',
    'staff_btn_add_employee',
  ];
  for (const lang of SUPPORTED_LANGUAGES) {
    const dict = translations[lang.code as keyof typeof translations] as Record<string, string>;
    for (const k of staffKeys) {
      assert.ok(dict[k], `Missing "${k}" for language "${lang.code}"`);
    }
    for (const k of Object.keys(translations.en).filter(key => key.startsWith('staff_'))) {
      assert.ok(dict[k], `Missing Staff Management key "${k}" for language "${lang.code}"`);
    }
  }
});

test('Staff Management uses standardized Export CSV / Export Excel / Export PDF labels and icons via StaffExportBar', () => {
  const exportBarSrc = fs.readFileSync(path.join(staffDir, 'StaffExportBar.tsx'), 'utf8');
  assert.match(exportBarSrc, /t\('btn_export_csv',\s*'Export CSV'\)/);
  assert.match(exportBarSrc, /t\('btn_export_excel',\s*'Export Excel'\)/);
  assert.match(exportBarSrc, /t\('btn_export_pdf',\s*'Export PDF'\)/);
  assert.match(exportBarSrc, /t\('staff_print',\s*'Print'\)/);
  assert.match(exportBarSrc, /<Icon name="download" size=\{14\} \/>/);
  assert.match(exportBarSrc, /<Icon name="printer" size=\{14\} \/>/);

  for (const file of ['EmployeesPage.tsx', 'SalaryPage.tsx', 'PerformancePage.tsx', 'AuditPage.tsx']) {
    const src = fs.readFileSync(path.join(staffDir, file), 'utf8');
    assert.match(src, /<StaffExportBar/, `${file} should use standardized StaffExportBar`);
    assert.doesNotMatch(src, /\bExportBar\b/, `${file} should not use legacy ExportBar`);
  }
  const reportsSrc = fs.readFileSync(path.join(staffDir, 'ReportsPage.tsx'), 'utf8');
  assert.match(reportsSrc, /exportEnterpriseExcel/);
  assert.match(reportsSrc, /exportEnterprisePdf/);
  assert.match(reportsSrc, /exportEnterpriseCsv/);
  assert.doesNotMatch(reportsSrc, /\bExportBar\b/);

  const exportBarSrc2 = fs.readFileSync(path.join(staffDir, 'StaffExportBar.tsx'), 'utf8');
  assert.match(exportBarSrc2, /onClick=\{\(\) => printSheet\(\)\}\s+disabled=\{!rows\.length\}/, 'Print button disables when no rows match');

  const css = fs.readFileSync(path.join(staffDir, 'staff.css'), 'utf8');
  assert.match(css, /\.att\.staff-root \.staff-export-bar\s*\{/);
  assert.match(css, /button\.mini\.staff-export-btn\s*\{/);
});

test('Organization member Details renders inline expanded card and print stylesheets do not blank Staff Management', () => {
  const orgSrc = fs.readFileSync(path.join(staffDir, 'OrganizationPage.tsx'), 'utf8');
  assert.match(orgSrc, /renderExpandedRow=/);
  assert.match(orgSrc, /staff-org-detail-card/);
  assert.match(orgSrc, /staff-org-detail-grid/);
  assert.doesNotMatch(orgSrc, /att-preview-line/);

  const attUi = fs.readFileSync(path.join(root, 'src', 'features', 'attendance', 'attendanceUi.tsx'), 'utf8');
  assert.match(attUi, /att-expanded-row/);

  const payrollCss = fs.readFileSync(path.join(root, 'src', 'features', 'payroll', 'payroll.css'), 'utf8');
  assert.doesNotMatch(payrollCss, /^\s*body \* \{\s*visibility:\s*hidden/m);
  assert.match(payrollCss, /body:has\(\.pay-print\) \* \{\s*visibility:\s*hidden/);

  const viewModalCss = fs.readFileSync(path.join(root, 'src', 'styles', 'ViewOrderModal.css'), 'utf8');
  assert.doesNotMatch(viewModalCss, /^\s*body \* \{\s*visibility:\s*hidden/m);
  assert.match(viewModalCss, /body:has\(\.view-order-modal\) \*/);

  const staffCss = fs.readFileSync(path.join(staffDir, 'staff.css'), 'utf8');
  assert.match(staffCss, /body:has\(\.staff-root\) \.att\.staff-root/);
  assert.match(staffCss, /body:has\(\.staff-root\) \.app/);

  const salSrc = fs.readFileSync(path.join(staffDir, 'SalaryPage.tsx'), 'utf8');
  assert.match(salSrc, /sanitizeNumericAmountInput/);
  assert.doesNotMatch(salSrc, /<input[\s\S]{0,120}type="number"[\s\S]{0,120}draft\.amount/);
  assert.match(salSrc, /<SalaryFld label="Pay mode"/);
  assert.match(salSrc, /<SalaryFld label="Bank name">/);
  assert.match(salSrc, /<SalaryFld label="Account number">/);
  assert.match(salSrc, /<SalaryFld label="IFSC">/);
  assert.match(salSrc, /Pay mode is required\./);

  const perfSrc = fs.readFileSync(path.join(staffDir, 'PerformancePage.tsx'), 'utf8');
  assert.match(perfSrc, /renderExpandedRow=/);
  assert.match(perfSrc, /staff-org-detail-card/);
  assert.doesNotMatch(perfSrc, /att-preview-line/);
  assert.match(perfSrc, /displayScore/);
  assert.match(perfSrc, /const rounded = Number\(n\.toFixed\(1\)\)/);
  assert.match(perfSrc, /<StaffExportBar/);
});

test('Salary & Bank Register enables persistent column resizing via Tbl', () => {
  const salSrc = fs.readFileSync(path.join(staffDir, 'SalaryPage.tsx'), 'utf8');
  assert.match(salSrc, /<Tbl[\s\S]*?resizable[\s\S]*?resizeKey="washdoor_staff_salary_col_widths"/);

  const attUi = fs.readFileSync(path.join(root, 'src', 'features', 'attendance', 'attendanceUi.tsx'), 'utf8');
  assert.match(attUi, /useTableColumnResize/);
  assert.match(attUi, /att-col-resizer/);

  const attCss = fs.readFileSync(path.join(root, 'src', 'features', 'attendance', 'attendance.css'), 'utf8');
  assert.match(attCss, /\.att \.att-col-resizer\s*\{[^}]*cursor:\s*col-resize;/);
  assert.match(attCss, /\.att \.att-scroll\.is-resizable table\.is-resized\s*\{[^}]*table-layout:\s*fixed;/);
});

test('Unified Staff & Attendance merges dashboards, keeps Register + Employee Attendance, moves Shifts/Holidays/Branches to Staff, and unifies Performance details', () => {
  const staffPageSrc = fs.readFileSync(path.join(staffDir, 'StaffManagementPage.tsx'), 'utf8');
  const dashboardSrc = fs.readFileSync(path.join(staffDir, 'StaffDashboard.tsx'), 'utf8');
  const perfSrc = fs.readFileSync(path.join(staffDir, 'PerformancePage.tsx'), 'utf8');
  const appSrc = fs.readFileSync(path.join(root, 'src', 'App.tsx'), 'utf8');

  assert.doesNotMatch(staffPageSrc, /'att_dashboard'/);
  assert.match(staffPageSrc, /keys:\s*\['att_register',\s*'att_daily'\]/);
  assert.match(staffPageSrc, /'Dashboard'/);
  assert.match(staffPageSrc, /'Shift Management'/);
  assert.match(staffPageSrc, /'Weekly Off & Holidays'/);
  assert.match(staffPageSrc, /'Branch Management'/);
  assert.match(staffPageSrc, /<Branches \{\.\.\.attProps\} \/>/);
  assert.match(staffPageSrc, /<Shifts \{\.\.\.attProps\} \/>/);
  assert.match(staffPageSrc, /<Holidays \{\.\.\.attProps\} \/>/);
  assert.doesNotMatch(staffPageSrc, /'Activity History'/);

  assert.match(dashboardSrc, /dayStatus\(attDb,\s*attEmp,\s*today\)/);
  assert.match(dashboardSrc, /st\?\.rec\?\.in \|\| '-'/);
  assert.match(dashboardSrc, /Weekly attendance chart/);
  assert.doesNotMatch(dashboardSrc, /Pending approvals/);
  assert.doesNotMatch(dashboardSrc, /Employees on leave/);
  assert.doesNotMatch(dashboardSrc, /Needs attention today/);

  assert.match(perfSrc, /Branch & Department/);
  assert.match(perfSrc, /Assigned Shift/);
  assert.match(perfSrc, /Monthly Attendance/);
  assert.match(perfSrc, /Salary & Pay Mode/);
  assert.match(perfSrc, /Statutory & Compliance/);
  assert.doesNotMatch(perfSrc, /<select[\s>]/);

  assert.match(appSrc, /label:\s*'Staff Management'/);
  assert.doesNotMatch(appSrc, /id:\s*'attendance',\s*label:\s*'Attendance'/);
  assert.match(appSrc, /tab === 'attendance'/);
  assert.match(appSrc, /initialTab=\{activeTab === 'attendance' \? 'att_register' : staffEntryTab\.tab\}/);
});

test('All Staff and Attendance list/table views enable persistent column resizing via Tbl', () => {
  const staffFiles = [
    'StaffDashboard.tsx',
    'EmployeesPage.tsx',
    'DocumentsPage.tsx',
    'OrganizationPage.tsx',
    'SalaryPage.tsx',
    'PerformancePage.tsx',
    'ReportsPage.tsx',
    'AuditPage.tsx',
  ];
  for (const file of staffFiles) {
    const src = fs.readFileSync(path.join(staffDir, file), 'utf8');
    assert.match(src, /<Tbl[\s\S]*?resizable/, `${file} should pass resizable to Tbl`);
    assert.match(src, /resizeKey=\{?["'`]washdoor_staff_/, `${file} should pass a persistent resizeKey`);
  }

  const attDir = path.join(root, 'src', 'features', 'attendance');
  for (const file of ['AttendanceDailyRegister.tsx', 'AttendanceOpsViews.tsx', 'AttendanceAdminViews.tsx']) {
    const src = fs.readFileSync(path.join(attDir, file), 'utf8');
    assert.match(src, /<Tbl[\s\S]*?resizable/, `${file} should pass resizable to Tbl`);
    assert.match(src, /resizeKey=\{?["'`]washdoor_att_/, `${file} should pass a persistent resizeKey`);
  }

  const staffCss = fs.readFileSync(path.join(staffDir, 'staff.css'), 'utf8');
  assert.match(staffCss, /\.att\.staff-root \.att-tbl-wrap \.att-scroll\.is-resizable thead th\s*\{[\s\S]*?padding-right:\s*18px;/);
});

test('PerformancePage calls staffBranchLabel with branchId, Staff views omit noisy loading banners, and search inputs clear icons', () => {
  const perfSrc = fs.readFileSync(path.join(staffDir, 'PerformancePage.tsx'), 'utf8');
  assert.match(perfSrc, /staffBranchLabel\(s\.branchId,\s*attDb,\s*stores\)/);
  assert.doesNotMatch(perfSrc, /staffBranchLabel\(s,\s*stores\)/);

  for (const file of ['EmployeesPage.tsx', 'DocumentsPage.tsx', 'SalaryPage.tsx', 'PerformancePage.tsx']) {
    const src = fs.readFileSync(path.join(staffDir, file), 'utf8');
    assert.doesNotMatch(src, /from the Staff API\.\.\./, `${file} should not render a persistent Staff API loading banner`);
  }

  const attCss = fs.readFileSync(path.join(root, 'src', 'features', 'attendance', 'attendance.css'), 'utf8');
  assert.match(attCss, /\.att \.att-register-search input[\s\S]*?padding-left:\s*34px\s*!important;/);
  assert.match(attCss, /\.att \.att-export-btn\s*\{[^}]*height:\s*36px\s*!important;/);

  const auditSrc = fs.readFileSync(path.join(staffDir, 'AuditPage.tsx'), 'utf8');
  assert.doesNotMatch(auditSrc, /Loading staff audit history from the server\.\.\./);
  assert.match(auditSrc, /cachedAuditList/);
});

test('StaffDashboard separates today holiday from upcoming holidays, includes Team Directory search/filters/export/columns, and keeps independent sidebar scroll', () => {
  const dashSrc = fs.readFileSync(path.join(staffDir, 'StaffDashboard.tsx'), 'utf8');
  assert.match(dashSrc, /const todayHoliday = attDb\.holidays\.find\(h => h\.date === today\)/);
  assert.match(dashSrc, /attDb\.holidays[\s\S]*?\.filter\(h => h\.date > today\)/);
  assert.match(dashSrc, /att-stats-5 staff-dash-kpis/);
  assert.doesNotMatch(dashSrc, /<Stat label="Late Arrivals"/);
  assert.doesNotMatch(dashSrc, /<Stat label="Half-day"/);
  assert.doesNotMatch(dashSrc, /att-today-summary/);
  assert.doesNotMatch(dashSrc, /bulkMarkAttendance/);
  assert.doesNotMatch(dashSrc, /Mark All Present/);
  assert.doesNotMatch(dashSrc, /staff-mark-all-btn/);
  assert.match(dashSrc, /staff-chart-yaxis/);
  assert.match(dashSrc, /staff-chart-tip/);
  assert.match(dashSrc, /aria-label="Search team directory"/);
  assert.match(dashSrc, /aria-label="Filter team directory by department"/);
  assert.match(dashSrc, /aria-label="Filter team directory by branch"/);
  assert.match(dashSrc, /aria-label="Filter team directory by shift"/);
  assert.match(dashSrc, /<StaffExportBar/);
  assert.match(dashSrc, /useTableColumns\('staff-dash-directory'/);
  assert.doesNotMatch(dashSrc, /<select[\s>]/);

  const attCss = fs.readFileSync(path.join(root, 'src', 'features', 'attendance', 'attendance.css'), 'utf8');
  assert.match(attCss, /\.att-nav\s*\{[\s\S]*?overscroll-behavior:\s*contain;/);
  assert.match(attCss, /\.att-stat\.half \.att-stat-ico/);
});

test('Staff Management, Organization, and Salary sub-tabs persist across browser refresh', () => {
  const staffPageSrc = fs.readFileSync(path.join(staffDir, 'StaffManagementPage.tsx'), 'utf8');
  assert.match(staffPageSrc, /washdoor_staff_active_tab/);
  assert.match(staffPageSrc, /washdoor_staff_schedule_subtab/);
  assert.match(staffPageSrc, /washdoor_staff_side_collapsed/);

  const orgSrc = fs.readFileSync(path.join(staffDir, 'OrganizationPage.tsx'), 'utf8');
  assert.match(orgSrc, /washdoor_staff_org_tab/);

  const payrollSrc = fs.readFileSync(path.join(root, 'src', 'features', 'payroll', 'PayrollPage.tsx'), 'utf8');
  assert.match(payrollSrc, /washdoor_payroll_salary_subtab/);
});
