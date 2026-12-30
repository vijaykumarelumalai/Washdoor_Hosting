/// <reference types="node" />

import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '../..');
const srcDir = path.join(root, 'src');
const staffRoot = path.join(srcDir, 'features', 'staff-management');

function walkSourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...walkSourceFiles(full));
    else if (/\.(ts|tsx|css)$/.test(ent.name)) out.push(full);
  }
  return out;
}

function resolvesToFile(basePath: string): boolean {
  const candidates = [
    basePath,
    `${basePath}.ts`,
    `${basePath}.tsx`,
    `${basePath}.js`,
    `${basePath}.jsx`,
    `${basePath}.css`,
    `${basePath}.json`,
    path.join(basePath, 'index.ts'),
    path.join(basePath, 'index.tsx'),
    path.join(basePath, 'index.js'),
  ];
  return candidates.some(p => fs.existsSync(p) && fs.statSync(p).isFile());
}

test('Staff Management consolidated folder structure exists and legacy scattered locations are removed', () => {
  const expectedSubfolders = [
    'attendance',
    'payroll',
    'staff',
    'hooks',
    'services',
    'types',
    'config',
    'utils',
    'i18n',
  ];
  for (const sub of expectedSubfolders) {
    const p = path.join(staffRoot, sub);
    assert.equal(fs.existsSync(p) && fs.statSync(p).isDirectory(), true, `Expected subfolder missing: ${sub}`);
  }

  const legacyPaths = [
    'src/features/attendance',
    'src/features/payroll',
    'src/features/staff',
    'src/hooks/staff',
    'src/app/config/staffApiConfig.ts',
    'src/utils/staffPermissions.ts',
    'src/i18n/staffTranslations.ts',
  ];
  for (const rel of legacyPaths) {
    const full = path.join(root, rel);
    if (fs.existsSync(full)) {
      const stat = fs.statSync(full);
      if (stat.isDirectory()) {
        assert.deepEqual(fs.readdirSync(full), [], `Legacy directory should be empty or removed: ${rel}`);
      } else {
        assert.fail(`Legacy file should not exist: ${rel}`);
      }
    }
  }
});

test('All local and @/ imports across src/ resolve to existing files (zero broken connectivity)', () => {
  const files = walkSourceFiles(srcDir);
  assert.ok(files.length > 50, 'Expected source files in src/');

  const broken: Array<{ file: string; spec: string }> = [];
  const importRe = /(?:from\s+|import\s*\(\s*|import\s+|@import\s+)["']([^"']+)["']/g;

  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    const dir = path.dirname(file);
    let match: RegExpExecArray | null;
    while ((match = importRe.exec(content)) !== null) {
      const spec = match[1];
      if (spec.startsWith('@/')) {
        const target = path.join(srcDir, spec.slice(2));
        if (!resolvesToFile(target)) {
          broken.push({ file: path.relative(srcDir, file), spec });
        }
      } else if (spec.startsWith('./') || spec.startsWith('../')) {
        const target = path.resolve(dir, spec);
        if (!resolvesToFile(target)) {
          broken.push({ file: path.relative(srcDir, file), spec });
        }
      }
    }
  }

  assert.deepEqual(broken, [], `Found broken imports: ${JSON.stringify(broken, null, 2)}`);
});

test('No source file references removed legacy scattered staff/attendance/payroll import paths', () => {
  const files = walkSourceFiles(srcDir).filter(f => !f.endsWith('staffStructureConnectivity.node.test.ts'));
  const legacyImportRe = /['"](?:@\/|\.\.?\/)+(?:features\/(?:attendance|payroll|staff(?!-management))\b|hooks\/staff\b|app\/config\/staffApiConfig|utils\/staffPermissions|i18n\/staffTranslations)/;

  const offenders: string[] = [];
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8');
    if (legacyImportRe.test(content)) {
      offenders.push(path.relative(srcDir, file));
    }
  }

  assert.deepEqual(offenders, [], `Found legacy import paths in: ${offenders.join(', ')}`);
});

test('Cross-feature pages and modules remain connected to consolidated Staff Management exports', () => {
  const appSrc = fs.readFileSync(path.join(srcDir, 'App.tsx'), 'utf8');
  assert.match(appSrc, /features\/staff-management\/payroll/);
  assert.match(appSrc, /features\/staff-management/);

  const staffMgmtPage = fs.readFileSync(path.join(staffRoot, 'StaffManagementPage.tsx'), 'utf8');
  assert.match(staffMgmtPage, /\.\/attendance\/attendanceEngine/);
  assert.match(staffMgmtPage, /\.\/attendance\/AttendanceDailyRegister/);
  assert.match(staffMgmtPage, /\.\/payroll\/PayrollPage/);

  const expensesPage = fs.readFileSync(path.join(srcDir, 'features/expenses/ExpensesPage.tsx'), 'utf8');
  assert.match(expensesPage, /staff-management\/services\/attendanceApiService/);
  assert.match(expensesPage, /staff-management\/services\/payrollApiService/);

  const settingsModule = fs.readFileSync(path.join(srcDir, 'features/settings/components/SettingsModule.tsx'), 'utf8');
  assert.match(settingsModule, /@\/features\/staff-management\/staff/);

  const posModule = fs.readFileSync(path.join(srcDir, 'features/orders/components/POSModule.tsx'), 'utf8');
  assert.match(posModule, /@\/features\/staff-management\/staff/);
});
