export type StaffStatus = 'Active' | 'Probation' | 'On Leave' | 'Inactive';
export type EmploymentType = 'Full-time' | 'Part-time' | 'Contract';
export type SalaryType = 'Monthly' | 'Daily' | 'Hourly';

export interface StaffDocument {
  type: string;        // e.g. 'Aadhaar', 'PAN', 'Address proof'
  fileName: string;    // name of the uploaded file
  expiry?: string;     // optional expiry date (YYYY-MM-DD)
  dataUrl?: string;    // file content (demo storage in the browser)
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
  emergencyName: string;
  emergencyPhone: string;
  dept: string;
  role: string;
  branchId: string;
  joinDate: string;
  employmentType: EmploymentType;
  status: StaffStatus;
  salaryType: SalaryType;
  baseSalary: number;
  bankName: string;
  accountNo: string;
  ifsc: string;
  crmAccess: boolean;
  username: string;
  permissions: string[];
  documents: StaffDocument[];
}