/// <reference types="node" />

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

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
  assert.match(formSrc, /<StaffFld label="Salary Amount \(₹\)" required>/);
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

test('EmployeesPage and DocumentsPage include enhanced filters and Employees list includes Shift, Employment Type, and Salary Type', () => {
  const empSrc = fs.readFileSync(path.join(staffDir, 'EmployeesPage.tsx'), 'utf8');
  assert.match(empSrc, /'Shift',\s*'Employment Type',\s*'Salary Type'/);
  assert.match(empSrc, /aria-label="Filter by shift"/);
  assert.match(empSrc, /aria-label="Filter by employment type"/);
  assert.match(empSrc, /aria-label="Filter by salary type"/);
  assert.match(empSrc, /staff-filter-pill/);

  const docSrc = fs.readFileSync(path.join(staffDir, 'DocumentsPage.tsx'), 'utf8');
  assert.match(docSrc, /aria-label="Filter by document type"/);
  assert.match(docSrc, /aria-label="Filter by department"/);
  assert.match(docSrc, /aria-label="Filter by branch"/);
  assert.match(docSrc, /staff-filter-pill/);
});

test('staff.css covers desktop, laptop, tablet, and mobile responsive breakpoints cleanly', () => {
  const css = fs.readFileSync(path.join(staffDir, 'staff.css'), 'utf8');
  assert.match(css, /@media \(max-width: 1180px\)/);
  assert.match(css, /@media \(max-width: 900px\)/);
  assert.match(css, /@media \(max-width: 640px\)/);
  assert.match(css, /@media \(max-width: 460px\)/);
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
