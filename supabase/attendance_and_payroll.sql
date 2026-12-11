-- ==============================================================================
-- WASHDOOR: Attendance & Payroll Modules Supabase Migration
-- Run directly in Supabase SQL Editor (Dashboard -> SQL Editor -> New Query)
-- Creates shared HR masters (branches, shifts, employees, profiles),
-- Attendance tables, Payroll tables, Attendance->Payroll sync bridge,
-- indexes, updated_at triggers, RLS policies, grants, and initial seed data.
-- ==============================================================================

-- 0. Shared updated_at trigger helper
CREATE OR REPLACE FUNCTION public.handle_hr_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ==============================================================================
-- 1. SHARED CORE HR MASTERS (Attendance + Payroll)
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.washdoor_branches (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name        VARCHAR(120) NOT NULL UNIQUE,
  is_active   BOOLEAN NOT NULL DEFAULT true,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.washdoor_shifts (
  id            TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  branch_id     TEXT REFERENCES public.washdoor_branches (id) ON DELETE SET NULL,
  name          VARCHAR(80) NOT NULL,
  start_time    TIME NOT NULL,
  end_time      TIME NOT NULL,
  break_minutes INTEGER NOT NULL DEFAULT 60 CHECK (break_minutes >= 0),
  break_start   TIME NOT NULL DEFAULT '13:00',
  break_end     TIME NOT NULL DEFAULT '14:00',
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.washdoor_employees (
  id                TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  code              VARCHAR(30) NOT NULL UNIQUE,
  name              VARCHAR(120) NOT NULL,
  branch_id         TEXT NOT NULL REFERENCES public.washdoor_branches (id) ON DELETE RESTRICT,
  shift_id          TEXT REFERENCES public.washdoor_shifts (id) ON DELETE SET NULL,
  department        VARCHAR(80) NOT NULL DEFAULT '',
  status            VARCHAR(20) NOT NULL DEFAULT 'Active'
                    CHECK (status IN ('Active', 'Inactive', 'On Hold')),
  joined_date       DATE NOT NULL DEFAULT CURRENT_DATE,
  daily_rate        NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (daily_rate >= 0),
  pay_model         VARCHAR(20) NOT NULL DEFAULT 'monthly'
                    CHECK (pay_model IN ('monthly', 'weekly', 'daily', 'hourly', 'garment', 'delivery', 'contract')),
  salary_rate       NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (salary_rate >= 0),
  ot_rate           NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (ot_rate >= 0),
  default_allowance NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (default_allowance >= 0),
  statutory_enabled BOOLEAN NOT NULL DEFAULT false,
  weekly_off_days   SMALLINT[] DEFAULT NULL,
  notes             TEXT NOT NULL DEFAULT '',
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.washdoor_employee_profiles (
  emp_id                 TEXT PRIMARY KEY REFERENCES public.washdoor_employees (id) ON DELETE CASCADE,
  mobile                 VARCHAR(15) NOT NULL DEFAULT '',
  email                  VARCHAR(160) NOT NULL DEFAULT '',
  dob                    DATE,
  address                TEXT NOT NULL DEFAULT '',
  ref_name               VARCHAR(120) NOT NULL DEFAULT '',
  ref_contact            VARCHAR(15) NOT NULL DEFAULT '',
  emergency_name         VARCHAR(120) NOT NULL DEFAULT '',
  emergency_contact      VARCHAR(15) NOT NULL DEFAULT '',
  pay_mode               VARCHAR(30) NOT NULL DEFAULT 'Bank Transfer'
                         CHECK (pay_mode IN ('Bank Transfer', 'UPI', 'Cash', 'Cheque')),
  divisor                INTEGER NOT NULL DEFAULT 30 CHECK (divisor > 0),
  work_history           TEXT NOT NULL DEFAULT '',
  pf_applicable          BOOLEAN NOT NULL DEFAULT false,
  pf_uan                 VARCHAR(30) NOT NULL DEFAULT '',
  pf_member_id           VARCHAR(40) NOT NULL DEFAULT '',
  esi_applicable         BOOLEAN NOT NULL DEFAULT false,
  esi_number             VARCHAR(30) NOT NULL DEFAULT '',
  bank_name              VARCHAR(120) NOT NULL DEFAULT '',
  account_holder         VARCHAR(120) NOT NULL DEFAULT '',
  account_no             VARCHAR(40) NOT NULL DEFAULT '',
  ifsc                   VARCHAR(20) NOT NULL DEFAULT '',
  bank_branch            VARCHAR(120) NOT NULL DEFAULT '',
  upi_app                VARCHAR(40) NOT NULL DEFAULT '',
  upi_id                 VARCHAR(120) NOT NULL DEFAULT '',
  upi_mobile             VARCHAR(15) NOT NULL DEFAULT '',
  doc_id_proof_path      TEXT NOT NULL DEFAULT '',
  doc_address_proof_path TEXT NOT NULL DEFAULT '',
  doc_photo_path         TEXT NOT NULL DEFAULT '',
  doc_resume_path        TEXT NOT NULL DEFAULT '',
  updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_washdoor_employees_branch ON public.washdoor_employees (branch_id);
CREATE INDEX IF NOT EXISTS idx_washdoor_employees_shift  ON public.washdoor_employees (shift_id);
CREATE INDEX IF NOT EXISTS idx_washdoor_employees_status ON public.washdoor_employees (status);

-- ==============================================================================
-- 2. ATTENDANCE MODULE TABLES
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.washdoor_attendance_settings (
  id              TEXT PRIMARY KEY DEFAULT 'default',
  work_hours      NUMERIC(4, 2) NOT NULL DEFAULT 8 CHECK (work_hours BETWEEN 1 AND 24),
  grace_min       INTEGER NOT NULL DEFAULT 10 CHECK (grace_min >= 0),
  full_day_hours  NUMERIC(4, 2) NOT NULL DEFAULT 7 CHECK (full_day_hours BETWEEN 1 AND 24),
  half_day_hours  NUMERIC(4, 2) NOT NULL DEFAULT 4 CHECK (half_day_hours BETWEEN 1 AND 12),
  ot_multiplier   NUMERIC(4, 2) NOT NULL DEFAULT 1.5 CHECK (ot_multiplier >= 1),
  min_ot_min      INTEGER NOT NULL DEFAULT 15 CHECK (min_ot_min >= 0),
  weekly_off_days SMALLINT[] NOT NULL DEFAULT ARRAY[0]::SMALLINT[],
  default_export  VARCHAR(10) NOT NULL DEFAULT 'csv' CHECK (default_export IN ('csv', 'xlsx', 'pdf')),
  print_header    VARCHAR(160) NOT NULL DEFAULT 'Washdoor Attendance Register',
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.washdoor_attendance_records (
  id                  TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  emp_id              TEXT NOT NULL REFERENCES public.washdoor_employees (id) ON DELETE CASCADE,
  work_date           DATE NOT NULL,
  check_in            TIME,
  check_out           TIME,
  break_min           INTEGER NOT NULL DEFAULT 0 CHECK (break_min >= 0),
  break_start         TIME,
  break_end           TIME,
  source              VARCHAR(10) NOT NULL DEFAULT 'Manual' CHECK (source IN ('Device', 'Manual')),
  status_override     VARCHAR(15) CHECK (status_override IN ('Present', 'Absent', 'Half-day')),
  half_day_part       VARCHAR(15) CHECK (half_day_part IN ('First-half', 'Second-half')),
  remarks             TEXT NOT NULL DEFAULT '',
  reviewed            BOOLEAN NOT NULL DEFAULT false,
  supervisor_approved BOOLEAN NOT NULL DEFAULT false,
  verified            BOOLEAN NOT NULL DEFAULT false,
  ot_status           VARCHAR(15) CHECK (ot_status IN ('Pending', 'Approved', 'Rejected')),
  ot_decision_reason  TEXT NOT NULL DEFAULT '',
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (emp_id, work_date)
);

CREATE INDEX IF NOT EXISTS idx_washdoor_att_rec_date ON public.washdoor_attendance_records (work_date);
CREATE INDEX IF NOT EXISTS idx_washdoor_att_rec_emp  ON public.washdoor_attendance_records (emp_id, work_date DESC);

CREATE TABLE IF NOT EXISTS public.washdoor_attendance_regularizations (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  emp_id          TEXT NOT NULL REFERENCES public.washdoor_employees (id) ON DELETE CASCADE,
  req_type        VARCHAR(30) NOT NULL
                  CHECK (req_type IN ('Missed Check-in', 'Missed Check-out', 'Incorrect Attendance')),
  work_date       DATE NOT NULL,
  requested_in    TIME,
  requested_out   TIME,
  status_override VARCHAR(15) CHECK (status_override IN ('Present', 'Half-day')),
  reason          TEXT NOT NULL,
  status          VARCHAR(15) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  decision_reason TEXT NOT NULL DEFAULT '',
  decided_at      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.washdoor_overtime_requests (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  emp_id          TEXT NOT NULL REFERENCES public.washdoor_employees (id) ON DELETE CASCADE,
  work_date       DATE NOT NULL,
  minutes         INTEGER NOT NULL CHECK (minutes >= 0),
  reason          TEXT NOT NULL DEFAULT '',
  status          VARCHAR(15) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  decision_reason TEXT NOT NULL DEFAULT '',
  decided_at      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (emp_id, work_date)
);

CREATE TABLE IF NOT EXISTS public.washdoor_leave_types (
  id                 TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  name               VARCHAR(80) NOT NULL UNIQUE,
  annual_days        INTEGER NOT NULL CHECK (annual_days >= 1),
  is_paid            BOOLEAN NOT NULL DEFAULT true,
  carry_forward_days INTEGER NOT NULL DEFAULT 0 CHECK (carry_forward_days >= 0),
  created_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.washdoor_leave_requests (
  id              TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  emp_id          TEXT NOT NULL REFERENCES public.washdoor_employees (id) ON DELETE CASCADE,
  leave_type_id   TEXT NOT NULL REFERENCES public.washdoor_leave_types (id) ON DELETE RESTRICT,
  from_date       DATE NOT NULL,
  to_date         DATE NOT NULL,
  reason          TEXT NOT NULL,
  status          VARCHAR(15) NOT NULL DEFAULT 'Pending' CHECK (status IN ('Pending', 'Approved', 'Rejected')),
  decision_reason TEXT NOT NULL DEFAULT '',
  decided_at      TEXT,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (to_date >= from_date)
);

CREATE TABLE IF NOT EXISTS public.washdoor_holidays (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  holiday_date DATE NOT NULL,
  name         VARCHAR(120) NOT NULL,
  category     VARCHAR(20) NOT NULL DEFAULT 'Public' CHECK (category IN ('Public', 'Festival')),
  UNIQUE (holiday_date, name)
);

CREATE TABLE IF NOT EXISTS public.washdoor_comp_offs (
  id          TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  emp_id      TEXT NOT NULL REFERENCES public.washdoor_employees (id) ON DELETE CASCADE,
  worked_date DATE NOT NULL,
  reason      TEXT NOT NULL,
  status      VARCHAR(15) NOT NULL DEFAULT 'Available' CHECK (status IN ('Available', 'Used')),
  used_date   DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.washdoor_shift_changes (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  emp_id         TEXT NOT NULL REFERENCES public.washdoor_employees (id) ON DELETE CASCADE,
  from_shift_id  TEXT REFERENCES public.washdoor_shifts (id) ON DELETE SET NULL,
  to_shift_id    TEXT NOT NULL REFERENCES public.washdoor_shifts (id) ON DELETE RESTRICT,
  effective_date DATE NOT NULL,
  changed_at     TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.washdoor_branch_transfers (
  id             TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  emp_id         TEXT NOT NULL REFERENCES public.washdoor_employees (id) ON DELETE CASCADE,
  from_branch_id TEXT REFERENCES public.washdoor_branches (id) ON DELETE SET NULL,
  to_branch_id   TEXT NOT NULL REFERENCES public.washdoor_branches (id) ON DELETE RESTRICT,
  effective_date DATE NOT NULL,
  reason         TEXT NOT NULL DEFAULT '',
  transferred_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS public.washdoor_attendance_month_locks (
  month_key  CHAR(7) PRIMARY KEY CHECK (month_key ~ '^\d{4}-\d{2}$'),
  locked     BOOLEAN NOT NULL DEFAULT false,
  reason     TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL,
  updated_by VARCHAR(120) NOT NULL DEFAULT 'Admin'
);

CREATE TABLE IF NOT EXISTS public.washdoor_attendance_notification_templates (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  event_name VARCHAR(120) NOT NULL,
  channel    VARCHAR(20) NOT NULL CHECK (channel IN ('Email', 'WhatsApp')),
  recipient  VARCHAR(30) NOT NULL CHECK (recipient IN ('Owner', 'Admin', 'Branch Manager', 'Employee')),
  subject    VARCHAR(200) NOT NULL,
  body       TEXT NOT NULL,
  UNIQUE (event_name, channel, recipient)
);

CREATE TABLE IF NOT EXISTS public.washdoor_attendance_notification_logs (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  sent_at    TEXT NOT NULL,
  event_name VARCHAR(120) NOT NULL,
  channel    VARCHAR(20) NOT NULL CHECK (channel IN ('Email', 'WhatsApp')),
  recipient  VARCHAR(30) NOT NULL CHECK (recipient IN ('Owner', 'Admin', 'Branch Manager', 'Employee')),
  target     VARCHAR(160) NOT NULL,
  message    TEXT NOT NULL,
  status     VARCHAR(20) NOT NULL DEFAULT 'Sent' CHECK (status IN ('Sent'))
);

CREATE TABLE IF NOT EXISTS public.washdoor_attendance_activity_logs (
  id        TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  logged_at TEXT NOT NULL,
  actor     VARCHAR(120) NOT NULL DEFAULT 'Admin',
  category  VARCHAR(30) NOT NULL
            CHECK (category IN ('Attendance Change', 'Manual Entry', 'Correction', 'Leave', 'Overtime', 'System')),
  summary   TEXT NOT NULL,
  old_value TEXT,
  new_value TEXT,
  reason    TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==============================================================================
-- 3. PAYROLL MODULE TABLES & ATTENDANCE SYNC BRIDGE
-- ==============================================================================

CREATE TABLE IF NOT EXISTS public.washdoor_payroll_rules (
  id            TEXT PRIMARY KEY DEFAULT 'default',
  month_days    INTEGER NOT NULL DEFAULT 26 CHECK (month_days > 0),
  week_days     INTEGER NOT NULL DEFAULT 6 CHECK (week_days > 0),
  hours_per_day NUMERIC(4, 2) NOT NULL DEFAULT 8 CHECK (hours_per_day > 0),
  ot_multiplier NUMERIC(4, 2) NOT NULL DEFAULT 1.5 CHECK (ot_multiplier >= 1),
  pf_pct        NUMERIC(5, 2) NOT NULL DEFAULT 12.00 CHECK (pf_pct >= 0),
  esi_pct       NUMERIC(5, 2) NOT NULL DEFAULT 0.75 CHECK (esi_pct >= 0),
  active_period_id TEXT,
  updated_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.washdoor_payroll_periods (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  start_date   DATE NOT NULL,
  end_date     DATE NOT NULL,
  status       VARCHAR(15) NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Finalized')),
  finalized_at TEXT,
  finalized_by VARCHAR(120),
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS public.washdoor_attendance_payroll_syncs (
  month_key         CHAR(7) PRIMARY KEY CHECK (month_key ~ '^\d{4}-\d{2}$'),
  period_id         TEXT REFERENCES public.washdoor_payroll_periods (id) ON DELETE SET NULL,
  matched_employees INTEGER NOT NULL DEFAULT 0 CHECK (matched_employees >= 0),
  synced_by         VARCHAR(120) NOT NULL DEFAULT 'Admin',
  synced_at_label   TEXT NOT NULL,
  synced_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.washdoor_payroll_work_entries (
  period_id             TEXT NOT NULL REFERENCES public.washdoor_payroll_periods (id) ON DELETE CASCADE,
  emp_id                TEXT NOT NULL REFERENCES public.washdoor_employees (id) ON DELETE CASCADE,
  present_days          NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (present_days >= 0),
  absent_days           NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (absent_days >= 0),
  paid_absence_days     NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (paid_absence_days >= 0),
  hours_worked          NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (hours_worked >= 0),
  crm_units             NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (crm_units >= 0),
  src_present_days      NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (src_present_days >= 0),
  src_absent_days       NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (src_absent_days >= 0),
  src_paid_absence_days NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (src_paid_absence_days >= 0),
  src_hours_worked      NUMERIC(8, 2) NOT NULL DEFAULT 0 CHECK (src_hours_worked >= 0),
  src_crm_units         NUMERIC(10, 2) NOT NULL DEFAULT 0 CHECK (src_crm_units >= 0),
  updated_at            TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (period_id, emp_id)
);

CREATE TABLE IF NOT EXISTS public.washdoor_payroll_adjustments (
  period_id          TEXT NOT NULL REFERENCES public.washdoor_payroll_periods (id) ON DELETE CASCADE,
  emp_id             TEXT NOT NULL REFERENCES public.washdoor_employees (id) ON DELETE CASCADE,
  ot_hours           NUMERIC(6, 2) NOT NULL DEFAULT 0 CHECK (ot_hours >= 0),
  bonus              NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (bonus >= 0),
  allowance_override NUMERIC(12, 2) CHECK (allowance_override >= 0),
  advance            NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (advance >= 0),
  other_deduction    NUMERIC(12, 2) NOT NULL DEFAULT 0 CHECK (other_deduction >= 0),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (period_id, emp_id)
);

CREATE TABLE IF NOT EXISTS public.washdoor_payroll_snapshots (
  period_id           TEXT NOT NULL REFERENCES public.washdoor_payroll_periods (id) ON DELETE CASCADE,
  emp_id              TEXT NOT NULL REFERENCES public.washdoor_employees (id) ON DELETE CASCADE,
  emp_code            VARCHAR(30) NOT NULL,
  emp_name            VARCHAR(120) NOT NULL,
  branch_name         VARCHAR(120) NOT NULL,
  pay_model           VARCHAR(20) NOT NULL,
  rate                NUMERIC(12, 2) NOT NULL,
  ot_rate             NUMERIC(12, 2) NOT NULL,
  present_days        NUMERIC(6, 2) NOT NULL,
  absent_days         NUMERIC(6, 2) NOT NULL,
  paid_absence_days   NUMERIC(6, 2) NOT NULL,
  hours_worked        NUMERIC(8, 2) NOT NULL,
  crm_units           NUMERIC(10, 2) NOT NULL,
  base_pay            NUMERIC(12, 2) NOT NULL,
  ot_hours            NUMERIC(6, 2) NOT NULL,
  ot_pay              NUMERIC(12, 2) NOT NULL,
  bonus               NUMERIC(12, 2) NOT NULL,
  allowance           NUMERIC(12, 2) NOT NULL,
  gross_pay           NUMERIC(12, 2) NOT NULL,
  statutory_deduction NUMERIC(12, 2) NOT NULL,
  advance_deduction   NUMERIC(12, 2) NOT NULL,
  other_deduction     NUMERIC(12, 2) NOT NULL,
  total_deductions    NUMERIC(12, 2) NOT NULL,
  net_pay             NUMERIC(12, 2) NOT NULL,
  created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (period_id, emp_id)
);

CREATE TABLE IF NOT EXISTS public.washdoor_payroll_payments (
  id           TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  period_id    TEXT NOT NULL REFERENCES public.washdoor_payroll_periods (id) ON DELETE RESTRICT,
  emp_id       TEXT NOT NULL REFERENCES public.washdoor_employees (id) ON DELETE RESTRICT,
  amount       NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
  method       VARCHAR(25) NOT NULL CHECK (method IN ('Cash', 'Bank Transfer', 'UPI', 'Cheque')),
  paid_date    DATE NOT NULL,
  reference_no VARCHAR(80) NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_washdoor_pay_payments_period ON public.washdoor_payroll_payments (period_id, emp_id);

CREATE TABLE IF NOT EXISTS public.washdoor_payroll_activity_logs (
  id         TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  kind       VARCHAR(20) NOT NULL CHECK (kind IN ('activity', 'override', 'change')),
  summary    TEXT NOT NULL,
  ts_ms      BIGINT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ==============================================================================
-- 4. UPDATED_AT TRIGGERS
-- ==============================================================================

DROP TRIGGER IF EXISTS trg_washdoor_branches_upd ON public.washdoor_branches;
CREATE TRIGGER trg_washdoor_branches_upd BEFORE UPDATE ON public.washdoor_branches
  FOR EACH ROW EXECUTE FUNCTION public.handle_hr_updated_at();

DROP TRIGGER IF EXISTS trg_washdoor_shifts_upd ON public.washdoor_shifts;
CREATE TRIGGER trg_washdoor_shifts_upd BEFORE UPDATE ON public.washdoor_shifts
  FOR EACH ROW EXECUTE FUNCTION public.handle_hr_updated_at();

DROP TRIGGER IF EXISTS trg_washdoor_employees_upd ON public.washdoor_employees;
CREATE TRIGGER trg_washdoor_employees_upd BEFORE UPDATE ON public.washdoor_employees
  FOR EACH ROW EXECUTE FUNCTION public.handle_hr_updated_at();

DROP TRIGGER IF EXISTS trg_washdoor_emp_profiles_upd ON public.washdoor_employee_profiles;
CREATE TRIGGER trg_washdoor_emp_profiles_upd BEFORE UPDATE ON public.washdoor_employee_profiles
  FOR EACH ROW EXECUTE FUNCTION public.handle_hr_updated_at();

DROP TRIGGER IF EXISTS trg_washdoor_att_settings_upd ON public.washdoor_attendance_settings;
CREATE TRIGGER trg_washdoor_att_settings_upd BEFORE UPDATE ON public.washdoor_attendance_settings
  FOR EACH ROW EXECUTE FUNCTION public.handle_hr_updated_at();

DROP TRIGGER IF EXISTS trg_washdoor_att_records_upd ON public.washdoor_attendance_records;
CREATE TRIGGER trg_washdoor_att_records_upd BEFORE UPDATE ON public.washdoor_attendance_records
  FOR EACH ROW EXECUTE FUNCTION public.handle_hr_updated_at();

DROP TRIGGER IF EXISTS trg_washdoor_pay_rules_upd ON public.washdoor_payroll_rules;
CREATE TRIGGER trg_washdoor_pay_rules_upd BEFORE UPDATE ON public.washdoor_payroll_rules
  FOR EACH ROW EXECUTE FUNCTION public.handle_hr_updated_at();

DROP TRIGGER IF EXISTS trg_washdoor_pay_periods_upd ON public.washdoor_payroll_periods;
CREATE TRIGGER trg_washdoor_pay_periods_upd BEFORE UPDATE ON public.washdoor_payroll_periods
  FOR EACH ROW EXECUTE FUNCTION public.handle_hr_updated_at();

DROP TRIGGER IF EXISTS trg_washdoor_pay_work_upd ON public.washdoor_payroll_work_entries;
CREATE TRIGGER trg_washdoor_pay_work_upd BEFORE UPDATE ON public.washdoor_payroll_work_entries
  FOR EACH ROW EXECUTE FUNCTION public.handle_hr_updated_at();

DROP TRIGGER IF EXISTS trg_washdoor_pay_adj_upd ON public.washdoor_payroll_adjustments;
CREATE TRIGGER trg_washdoor_pay_adj_upd BEFORE UPDATE ON public.washdoor_payroll_adjustments
  FOR EACH ROW EXECUTE FUNCTION public.handle_hr_updated_at();

-- ==============================================================================
-- 5. SEED DEFAULT SETTINGS, RULES & BASE MASTERS (Idempotent)
-- ==============================================================================

INSERT INTO public.washdoor_branches (id, name) VALUES
  ('b1', 'Main Branch'),
  ('b2', 'City Centre')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.washdoor_shifts (id, branch_id, name, start_time, end_time, break_minutes, break_start, break_end) VALUES
  ('s1', 'b1', 'Morning', '09:00', '18:00', 60, '13:00', '14:00'),
  ('s2', 'b1', 'General', '10:00', '19:00', 60, '13:30', '14:30'),
  ('s3', 'b2', 'Evening', '14:00', '22:00', 45, '18:00', '18:45')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.washdoor_leave_types (id, name, annual_days, is_paid, carry_forward_days) VALUES
  ('l1', 'Casual Leave', 12, true, 4),
  ('l2', 'Sick Leave', 8, true, 2),
  ('l3', 'Paid Leave', 15, true, 6),
  ('l4', 'Unpaid Leave', 30, false, 0)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.washdoor_attendance_settings (id) VALUES ('default')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.washdoor_payroll_rules (id) VALUES ('default')
ON CONFLICT (id) DO NOTHING;

-- ==============================================================================
-- 6. ROW LEVEL SECURITY (RLS) & GRANTS
-- ==============================================================================

DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'washdoor_branches',
    'washdoor_shifts',
    'washdoor_employees',
    'washdoor_employee_profiles',
    'washdoor_attendance_settings',
    'washdoor_attendance_records',
    'washdoor_attendance_regularizations',
    'washdoor_overtime_requests',
    'washdoor_leave_types',
    'washdoor_leave_requests',
    'washdoor_holidays',
    'washdoor_comp_offs',
    'washdoor_shift_changes',
    'washdoor_branch_transfers',
    'washdoor_attendance_month_locks',
    'washdoor_attendance_notification_templates',
    'washdoor_attendance_notification_logs',
    'washdoor_attendance_activity_logs',
    'washdoor_payroll_rules',
    'washdoor_payroll_periods',
    'washdoor_attendance_payroll_syncs',
    'washdoor_payroll_work_entries',
    'washdoor_payroll_adjustments',
    'washdoor_payroll_snapshots',
    'washdoor_payroll_payments',
    'washdoor_payroll_activity_logs'
  ]
  LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);
    EXECUTE format('DROP POLICY IF EXISTS "allow_all_%s" ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY "allow_all_%s" ON public.%I FOR ALL USING (true) WITH CHECK (true);',
      tbl, tbl
    );
    EXECUTE format('GRANT ALL ON public.%I TO anon, authenticated, service_role;', tbl);
  END LOOP;
END $$;

-- Refresh PostgREST schema cache so API endpoints see new tables immediately
NOTIFY pgrst, 'reload schema';

-- Daily attendance closure (per date + branch). Added for Close Attendance for the Day.
CREATE TABLE IF NOT EXISTS public.washdoor_attendance_day_closures (
  closure_key  TEXT PRIMARY KEY, -- format: YYYY-MM-DD__<branchId|all>
  work_date    DATE NOT NULL,
  branch_id    TEXT NOT NULL DEFAULT '',
  closed       BOOLEAN NOT NULL DEFAULT false,
  closed_at    TEXT NOT NULL DEFAULT '',
  closed_by    VARCHAR(120) NOT NULL DEFAULT '',
  reason       TEXT NOT NULL DEFAULT '',
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_washdoor_att_day_closures_date ON public.washdoor_attendance_day_closures (work_date);
