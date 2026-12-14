/// <reference types="node" />

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  cleanPhoneInput,
  isValidMobile10,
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

  for (const file of ['EmployeesPage.tsx', 'DocumentsPage.tsx', 'SalaryPage.tsx', 'PerformancePage.tsx', 'AuditPage.tsx']) {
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
  assert.doesNotMatch(payroll, /Rows per page:/);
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
