export type StaffStatus = 'Active' | 'Probation' | 'On Leave' | 'Inactive';
export type EmploymentType = 'Full-time' | 'Part-time' | 'Contract' | 'Intern' | 'Temporary';
export type SalaryType =
  | 'Monthly'
  | 'Weekly'
  | 'Daily'
  | 'Hourly'
  | 'Garment-based'
  | 'Delivery-based'
  | 'Contract';

export interface StaffDocument {
  type: string;        // e.g. 'Aadhaar', 'PAN', 'Address proof', 'Bank Passbook', 'UPI QR Code'
  fileName: string;    // name of the uploaded file
  expiry?: string;     // optional expiry date (YYYY-MM-DD)
  dataUrl?: string;    // file content (demo storage in the browser)
  id?: string;
  storedFileId?: string;
  contentType?: string;
  fileSize?: number;
}

export interface StaffMember {
  id: string;
  code: string;
  name: string;
  phone: string;
  email: string;
  dob: string;
  gender: string;
  address: string;
  refName?: string;
  refPhone?: string;
  emergencyName: string;
  emergencyPhone: string;
  dept: string;
  role: string;
  branchId: string;
  shiftId?: string;
  joinDate: string;
  employmentType: EmploymentType;
  status: StaffStatus;
  workHistory?: string;
  salaryType: SalaryType;
  baseSalary: number;
  payMode?: string;
  divisor?: number;
  weekWorkingDaysDivisor?: number;
  otRate?: number;
  otMultiplier?: number;
  allowance?: number;
  pfApplicable?: 'Yes' | 'No';
  pfUan?: string;
  pfMemberId?: string;
  pfPercent?: number;
  esiApplicable?: 'Yes' | 'No';
  esiNumber?: string;
  esiPercent?: number;
  bankName: string;
  accountHolder?: string;
  accountNo: string;
  ifsc: string;
  bankBranch?: string;
  upiApp?: string;
  upiId?: string;
  upiMobile?: string;
  crmAccess: boolean;
  username: string;
  permissions: string[];
  documents: StaffDocument[];
  rowVersion?: number;
  compensationVersion?: number;
  pfVersion?: number;
  esiVersion?: number;
}

