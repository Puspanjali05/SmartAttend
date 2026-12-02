export interface SchoolSeedItem {
  code: string;
  name: string;
  departmentCode: string;
  sortOrder: number;
}

export interface DegreeSeedItem {
  code: string;
  name: string;
  maxSemesters: number;
  sortOrder: number;
}

export interface CourseSeedItem {
  code: string;
  schoolCode: string;
  degreeCode: string;
  name: string;
  maxSemesters: number;
}

export interface SemesterSeedItem {
  number: number;
  name: string;
  academicYear: string;
}

export const OUTR_SCHOOLS: SchoolSeedItem[] = [
  {
    code: 'BIO',
    name: 'Biotechnology Department',
    departmentCode: 'BIO',
    sortOrder: 1,
  },
  {
    code: 'SBSH',
    name: 'School of Basic Sciences and Humanities',
    departmentCode: 'SBSH',
    sortOrder: 2,
  },
  {
    code: 'SCS',
    name: 'School of Computer Sciences',
    departmentCode: 'CSE',
    sortOrder: 3,
  },
  {
    code: 'SES',
    name: 'School of Electrical Sciences',
    departmentCode: 'EE',
    sortOrder: 4,
  },
  {
    code: 'SELS',
    name: 'School of Electronic Sciences',
    departmentCode: 'ECE',
    sortOrder: 5,
  },
  {
    code: 'SIP',
    name: 'School of Infrastructure and Planning',
    departmentCode: 'CE',
    sortOrder: 6,
  },
  {
    code: 'SMS',
    name: 'School of Mechanical Sciences',
    departmentCode: 'ME',
    sortOrder: 7,
  },
  {
    code: 'TEX',
    name: 'Textile Engineering Department',
    departmentCode: 'TEX',
    sortOrder: 8,
  },
];

export const OUTR_DEGREES: DegreeSeedItem[] = [
  { code: 'BTECH', name: 'B.Tech.', maxSemesters: 8, sortOrder: 1 },
  { code: 'INT_MSC', name: 'Integrated M.Sc.', maxSemesters: 10, sortOrder: 2 },
  { code: 'MSC', name: 'M.Sc.', maxSemesters: 4, sortOrder: 3 },
  { code: 'MTECH', name: 'M.Tech.', maxSemesters: 4, sortOrder: 4 },
  { code: 'MTECH_PT', name: 'M.Tech. (Part Time)', maxSemesters: 6, sortOrder: 5 },
  { code: 'MTECH_RES', name: 'M.Tech. (Research)', maxSemesters: 4, sortOrder: 6 },
  { code: 'BARCH', name: 'B.Arch.', maxSemesters: 10, sortOrder: 7 },
  { code: 'BPLAN', name: 'B.Plan', maxSemesters: 8, sortOrder: 8 },
  { code: 'MPLAN', name: 'M.Plan', maxSemesters: 4, sortOrder: 9 },
  { code: 'MCA', name: 'MCA', maxSemesters: 4, sortOrder: 10 },
  { code: 'MBA', name: 'MBA', maxSemesters: 4, sortOrder: 11 },
  { code: 'PHD_FT', name: 'Ph.D. (Full Time)', maxSemesters: 10, sortOrder: 12 },
  { code: 'PHD_PT', name: 'Ph.D. (Part Time)', maxSemesters: 10, sortOrder: 13 },
  { code: 'PHD_EX', name: 'Ph.D. (Executive)', maxSemesters: 10, sortOrder: 14 },
];

const DEGREE_SEM_MAP = new Map(OUTR_DEGREES.map((d) => [d.code, d.maxSemesters]));

function course(
  code: string,
  schoolCode: string,
  degreeCode: string,
  name: string,
  maxSemesters?: number
): CourseSeedItem {
  return {
    code,
    schoolCode,
    degreeCode,
    name,
    maxSemesters: maxSemesters ?? DEGREE_SEM_MAP.get(degreeCode) ?? 8,
  };
}

export const OUTR_COURSES: CourseSeedItem[] = [
  // 1. Biotechnology Department
  course('BIO_BTECH_BIO', 'BIO', 'BTECH', 'Biotechnology'),
  course('BIO_MTECH_BIO', 'BIO', 'MTECH', 'Biotechnology'),
  course('BIO_MTECH_RES_BIO', 'BIO', 'MTECH_RES', 'Biotechnology'),
  course('BIO_MTECH_RES_STRUCT', 'BIO', 'MTECH_RES', 'Structural Engineering'),
  course('BIO_PHD_FT_BIO', 'BIO', 'PHD_FT', 'Department of Biotechnology'),

  // 2. School of Basic Sciences and Humanities
  course('SBSH_IMSC_CHEM', 'SBSH', 'INT_MSC', 'Chemistry'),
  course('SBSH_IMSC_MNC', 'SBSH', 'INT_MSC', 'Mathematics and Computing'),
  course('SBSH_IMSC_PHY', 'SBSH', 'INT_MSC', 'Physics'),
  course('SBSH_MSC_CHEM', 'SBSH', 'MSC', 'Chemistry'),
  course('SBSH_MSC_MNC', 'SBSH', 'MSC', 'Mathematics and Computing'),
  course('SBSH_MSC_PHY', 'SBSH', 'MSC', 'Physics'),
  course('SBSH_PHD_FT_CHEM', 'SBSH', 'PHD_FT', 'School of Basic Sciences and Humanities (Chem)'),
  course('SBSH_PHD_FT_HUM', 'SBSH', 'PHD_FT', 'School of Basic Sciences and Humanities (Hum)'),
  course('SBSH_PHD_FT_PHY', 'SBSH', 'PHD_FT', 'School of Basic Sciences and Humanities (Phy)'),
  course('SBSH_PHD_PT_HUM', 'SBSH', 'PHD_PT', 'School of Basic Sciences and Humanities (Hum)'),
  course('SBSH_PHD_PT_MATH', 'SBSH', 'PHD_PT', 'School of Basic Sciences and Humanities (Math)'),

  // 3. School of Computer Sciences
  course('SCS_BTECH_CE', 'SCS', 'BTECH', 'Computer Engineering'),
  course('SCS_BTECH_CSE', 'SCS', 'BTECH', 'Computer Science and Engineering'),
  course(
    'SCS_BTECH_AIML',
    'SCS',
    'BTECH',
    'Computer Science and Engineering (Artificial Intelligence and Machine Learning)'
  ),
  course('SCS_BTECH_IT', 'SCS', 'BTECH', 'Information Technology'),
  course('SCS_MTECH_CSE', 'SCS', 'MTECH', 'Computer Science and Engineering'),
  course('SCS_MTECH_IT', 'SCS', 'MTECH', 'Information Technology'),
  course('SCS_MTECH_PT_IT', 'SCS', 'MTECH_PT', 'Information Technology'),
  course('SCS_MTECH_RES_CS', 'SCS', 'MTECH_RES', 'Computer Science'),
  course('SCS_MCA_MCA', 'SCS', 'MCA', 'Master in Computer Application'),
  course('SCS_PHD_FT_SCS', 'SCS', 'PHD_FT', 'School of Computer Sciences'),

  // 4. School of Electrical Sciences
  course('SES_BTECH_EE', 'SES', 'BTECH', 'Electrical Engineering'),
  course('SES_MTECH_ESM', 'SES', 'MTECH', 'Energy System and Management'),
  course('SES_MTECH_PED', 'SES', 'MTECH', 'Power Electronics & Drives'),
  course('SES_MTECH_PSE', 'SES', 'MTECH', 'Power System Engineering'),
  course('SES_MTECH_PT_PSE', 'SES', 'MTECH_PT', 'Power System Engineering'),
  course('SES_PHD_EX_SES', 'SES', 'PHD_EX', 'School of Electrical Sciences'),
  course('SES_PHD_FT_SES', 'SES', 'PHD_FT', 'School of Electrical Sciences'),
  course('SES_PHD_PT_SES', 'SES', 'PHD_PT', 'School of Electrical Sciences'),

  // 5. School of Electronic Sciences
  course('SELS_BTECH_ECE', 'SELS', 'BTECH', 'Electronics and Communication Engineering'),
  course('SELS_BTECH_EIE', 'SELS', 'BTECH', 'Electronics and Instrumentation Engineering'),
  course('SELS_BTECH_IEE', 'SELS', 'BTECH', 'Instrumentation and Electronics Engineering'),
  course('SELS_MTECH_ECE', 'SELS', 'MTECH', 'Electronics and Communication Engineering'),
  course('SELS_MTECH_ICE', 'SELS', 'MTECH', 'Instrumentation and Control Engineering'),
  course('SELS_MTECH_SEMI', 'SELS', 'MTECH', 'Semiconductor Technology'),
  course('SELS_MTECH_VLSI', 'SELS', 'MTECH', 'VLSI Design and Embedded System'),
  course('SELS_MTECH_PT_ICE', 'SELS', 'MTECH_PT', 'Instrumentation and Control Engineering'),
  course('SELS_MTECH_RES_EIE', 'SELS', 'MTECH_RES', 'Electronics and Instrumentation Engineering'),
  course('SELS_PHD_FT_SELS', 'SELS', 'PHD_FT', 'School of Electronic Sciences'),
  course('SELS_PHD_PT_SELS', 'SELS', 'PHD_PT', 'School of Electronic Sciences'),

  // 6. School of Infrastructure and Planning
  course('SIP_BARCH_ARCH', 'SIP', 'BARCH', 'Bachelor of Architecture'),
  course('SIP_BPLAN_PLAN', 'SIP', 'BPLAN', 'Bachelor of Planning'),
  course('SIP_BTECH_CIVIL', 'SIP', 'BTECH', 'Civil Engineering'),
  course('SIP_MPLAN_URP', 'SIP', 'MPLAN', 'Urban and Regional Planning'),
  course('SIP_MTECH_CEM', 'SIP', 'MTECH', 'Construction Engineering and Management'),
  course('SIP_MTECH_GEO', 'SIP', 'MTECH', 'Geotechnical Engineering'),
  course('SIP_MTECH_STRUCT', 'SIP', 'MTECH', 'Structural Engineering'),
  course('SIP_MTECH_WRE', 'SIP', 'MTECH', 'Water Resources Engineering'),
  course('SIP_MTECH_PT_WRE', 'SIP', 'MTECH_PT', 'Water Resources Engineering'),
  course('SIP_PHD_FT_SIP', 'SIP', 'PHD_FT', 'School of Infrastructure and Planning'),

  // 7. School of Mechanical Sciences
  course('SMS_BTECH_AERO', 'SMS', 'BTECH', 'Aerospace Engineering'),
  course('SMS_BTECH_ME', 'SMS', 'BTECH', 'Mechanical Engineering'),
  course(
    'SMS_BTECH_RAI',
    'SMS',
    'BTECH',
    'Mechanical Engineering (Robotics and Artificial Intelligence)'
  ),
  course('SMS_BTECH_MME', 'SMS', 'BTECH', 'Metallurgical and Materials Engineering'),
  course('SMS_MTECH_IEM', 'SMS', 'MTECH', 'Industrial Engineering and Management'),
  course('SMS_MTECH_MSD', 'SMS', 'MTECH', 'Mechanical Systems Design'),
  course('SMS_MTECH_MML', 'SMS', 'MTECH', 'Mechatronics and Machine Learning'),
  course('SMS_MTECH_RM', 'SMS', 'MTECH', 'Robotics and Mechatronics'),
  course('SMS_MTECH_TH', 'SMS', 'MTECH', 'Thermal Engineering'),
  course('SMS_MTECH_PT_IEM', 'SMS', 'MTECH_PT', 'Industrial Engineering and Management'),
  course('SMS_MBA_MBA', 'SMS', 'MBA', 'Master of Business Administration'),
  course('SMS_PHD_EX_SMS', 'SMS', 'PHD_EX', 'School of Mechanical Sciences'),
  course('SMS_PHD_FT_SMS', 'SMS', 'PHD_FT', 'School of Mechanical Sciences'),
  course('SMS_PHD_PT_SMS', 'SMS', 'PHD_PT', 'School of Mechanical Sciences'),

  // 8. Textile Engineering Department
  course('TEX_BTECH_FAT', 'TEX', 'BTECH', 'Fashion & Apparel Technology'),
  course('TEX_BTECH_TEX', 'TEX', 'BTECH', 'Textile Engineering'),
  course('TEX_MTECH_TCP', 'TEX', 'MTECH', 'Textile Chemical Processing'),
  course('TEX_MTECH_TEX', 'TEX', 'MTECH', 'Textile Engineering'),
  course('TEX_PHD_FT_TEX', 'TEX', 'PHD_FT', 'Department of Textile Engineering'),
  course('TEX_PHD_PT_TEX', 'TEX', 'PHD_PT', 'Department of Textile Engineering'),
];

export const OUTR_SEMESTERS: SemesterSeedItem[] = [
  { number: 1, name: '1st Semester', academicYear: '2026-27' },
  { number: 2, name: '2nd Semester', academicYear: '2026-27' },
  { number: 3, name: '3rd Semester', academicYear: '2026-27' },
  { number: 4, name: '4th Semester', academicYear: '2026-27' },
  { number: 5, name: '5th Semester', academicYear: '2026-27' },
  { number: 6, name: '6th Semester', academicYear: '2026-27' },
  { number: 7, name: '7th Semester', academicYear: '2026-27' },
  { number: 8, name: '8th Semester', academicYear: '2026-27' },
  { number: 9, name: '9th Semester', academicYear: '2026-27' },
  { number: 10, name: '10th Semester', academicYear: '2026-27' },
];

export const DEFAULT_ACADEMIC_EXAMPLE = {
  schoolCode: 'SCS',
  degreeCode: 'BTECH',
  courseCode: 'SCS_BTECH_IT',
  semesterNumber: 7,
} as const;
