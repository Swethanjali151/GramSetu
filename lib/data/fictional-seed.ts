import { addDays, subDays } from 'date-fns';

export interface SeedJurisdiction {
  id: string;
  parent_id: string | null;
  type: 'village' | 'mandal' | 'district' | 'state';
  name: string;
}

export interface SeedDepartment {
  id: string;
  name_en: string;
  name_te: string;
  name_hi: string;
}

export interface SeedCategory {
  id: string;
  department_id: string;
  name_en: string;
  name_te: string;
  name_hi: string;
  keywords: string[];
}

export interface SeedOfficer {
  id: string;
  department_id: string | null;
  jurisdiction_id: string;
  level: number;
  designation: string;
  email: string;
  office_type: 'officer' | 'minister_office' | 'cm_office';
}

export interface SeedMediaContact {
  id: string;
  name: string;
  email: string;
  opted_in: boolean;
}

export interface SeedGrievanceSample {
  id: string;
  public_code: string;
  citizen_id: string;
  category_id: string;
  department_id: string;
  jurisdiction_id: string;
  title: string;
  description: string;
  language: 'en' | 'hi' | 'te';
  status: 'open' | 'in_progress' | 'need_info' | 'resolved' | 'closed' | 'public_disclosure';
  current_level: number;
  current_officer_id: string;
  supporter_count: number;
  level_entered_at: Date;
  due_at: Date;
  sla_paused_at: Date | null;
  resolved_at: Date | null;
  public_disclosed_at: Date | null;
  created_at: Date;
  events: Array<{
    id: string;
    type:
      | 'created'
      | 'routed'
      | 'assigned'
      | 'status_change'
      | 'comment'
      | 'escalated'
      | 'reminder'
      | 'media_alert'
      | 'resolved'
      | 'reopened';
    from_level: number | null;
    to_level: number | null;
    note: string;
    created_at: Date;
  }>;
}

export const FICTIONAL_JURISDICTIONS: SeedJurisdiction[] = [
  // 1 State
  {
    id: '10000000-0000-4000-8000-000000000001',
    parent_id: null,
    type: 'state',
    name: 'Dakshinaprastha (Fictional State)',
  },
  // 2 Districts
  {
    id: '10000000-0000-4000-8000-000000000010',
    parent_id: '10000000-0000-4000-8000-000000000001',
    type: 'district',
    name: 'Nallamala Valley District',
  },
  {
    id: '10000000-0000-4000-8000-000000000020',
    parent_id: '10000000-0000-4000-8000-000000000001',
    type: 'district',
    name: 'Godavari Plains District',
  },
  // 4 Mandals
  {
    id: '10000000-0000-4000-8000-000000000100',
    parent_id: '10000000-0000-4000-8000-000000000010',
    type: 'mandal',
    name: 'Kothapalle Mandal',
  },
  {
    id: '10000000-0000-4000-8000-000000000200',
    parent_id: '10000000-0000-4000-8000-000000000010',
    type: 'mandal',
    name: 'Peddavoora Mandal',
  },
  {
    id: '10000000-0000-4000-8000-000000000300',
    parent_id: '10000000-0000-4000-8000-000000000020',
    type: 'mandal',
    name: 'Ramavaram Mandal',
  },
  {
    id: '10000000-0000-4000-8000-000000000400',
    parent_id: '10000000-0000-4000-8000-000000000020',
    type: 'mandal',
    name: 'Suryapeta Rural Mandal',
  },
  // 10 Villages
  {
    id: '10000000-0000-4000-8000-000000001001',
    parent_id: '10000000-0000-4000-8000-000000000100',
    type: 'village',
    name: 'Chintalapudi Village',
  },
  {
    id: '10000000-0000-4000-8000-000000001002',
    parent_id: '10000000-0000-4000-8000-000000000100',
    type: 'village',
    name: 'Vempalle Village',
  },
  {
    id: '10000000-0000-4000-8000-000000001003',
    parent_id: '10000000-0000-4000-8000-000000000100',
    type: 'village',
    name: 'Narasapuram Village',
  },
  {
    id: '10000000-0000-4000-8000-000000001004',
    parent_id: '10000000-0000-4000-8000-000000000200',
    type: 'village',
    name: 'Mallepalle Village',
  },
  {
    id: '10000000-0000-4000-8000-000000001005',
    parent_id: '10000000-0000-4000-8000-000000000200',
    type: 'village',
    name: 'Gurrampode Village',
  },
  {
    id: '10000000-0000-4000-8000-000000001006',
    parent_id: '10000000-0000-4000-8000-000000000200',
    type: 'village',
    name: 'Ananthagiri Village',
  },
  {
    id: '10000000-0000-4000-8000-000000001007',
    parent_id: '10000000-0000-4000-8000-000000000300',
    type: 'village',
    name: 'Kovvurupadu Village',
  },
  {
    id: '10000000-0000-4000-8000-000000001008',
    parent_id: '10000000-0000-4000-8000-000000000300',
    type: 'village',
    name: 'Tallapudi Village',
  },
  {
    id: '10000000-0000-4000-8000-000000001009',
    parent_id: '10000000-0000-4000-8000-000000000400',
    type: 'village',
    name: 'Chilukuru Village',
  },
  {
    id: '10000000-0000-4000-8000-000000001010',
    parent_id: '10000000-0000-4000-8000-000000000400',
    type: 'village',
    name: 'Garidepalle Village',
  },
];

// 6 Departments
export const FICTIONAL_DEPARTMENTS: SeedDepartment[] = [
  {
    id: '20000000-0000-4000-8000-000000000001',
    name_en: 'Roads and Buildings',
    name_te: 'రహదారులు మరియు భవనాలు',
    name_hi: 'सड़क एवं भवन निर्माण',
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    name_en: 'Rural Water Supply',
    name_te: 'గ్రామీణ నీటి సరఫరా',
    name_hi: 'ग्रामीण जल आपूर्ति',
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    name_en: 'Electricity',
    name_te: 'విద్యుత్ శాఖ',
    name_hi: 'विद्युत विभाग',
  },
  {
    id: '20000000-0000-4000-8000-000000000005',
    name_en: 'Civil Supplies',
    name_te: 'పౌర సరఫరాల శాఖ',
    name_hi: 'नागरिक आपूर्ति विभाग',
  },
  {
    id: '20000000-0000-4000-8000-000000000006',
    name_en: 'Social Welfare / Pensions',
    name_te: 'సాంఘిక సంక్షేమం మరియు పెన్షన్లు',
    name_hi: 'सामाजिक कल्याण एवं पेंशन',
  },
  {
    id: '20000000-0000-4000-8000-000000000007',
    name_en: 'Education / Health',
    name_te: 'విద్య మరియు ఆరోగ్య శాఖ',
    name_hi: 'शिक्षा एवं स्वास्थ्य विभाग',
  },
];

export const FICTIONAL_CATEGORIES: SeedCategory[] = [
  {
    id: '30000000-0000-4000-8000-000000000001',
    department_id: '20000000-0000-4000-8000-000000000001',
    name_en: 'Road Damage',
    name_te: 'రోడ్డు మరమ్మతు',
    name_hi: 'सड़क मरम्मत',
    keywords: [
      'road',
      'pothole',
      'potholes',
      'culvert',
      'tar',
      'muddy road',
      'broken road',
      'sadak',
      'gadda',
      'gaddha',
      'khadda',
      'kacha road',
      'tooti sadak',
      'rodd',
      'guntha',
      'guntalu',
      'rasta',
      'రోడ్డు',
      'గుంత',
      'గుంతలు',
      'దారి',
      'सड़क',
      'गड्ढा',
      'गड्ढे',
      'रास्ता',
      'खराब सड़क',
    ],
  },
  {
    id: '30000000-0000-4000-8000-000000000002',
    department_id: '20000000-0000-4000-8000-000000000002',
    name_en: 'Drinking Water Supply',
    name_te: 'తాగునీటి సరఫరా',
    name_hi: 'पेयजल आपूर्ति',
    keywords: [
      'water',
      'drinking water',
      'borewell',
      'handpump',
      'tap',
      'pipeline',
      'water tank',
      'leakage',
      'pani',
      'paani',
      'nal',
      'nalka',
      'pine ka pani',
      'tanki',
      'neeru',
      'neellu',
      'thaguneeru',
      'boru',
      'chetipampu',
      'nalla',
      'kulla',
      'నీరు',
      'నీళ్ళు',
      'తాగునీరు',
      'బోరు',
      'చేతిపంపు',
      'నల్లా',
      'పైపు',
      'पानी',
      'पेयजल',
      'हैंडपंप',
      'बोरवेल',
      'नल',
      'टंकी',
    ],
  },
  {
    id: '30000000-0000-4000-8000-000000000003',
    department_id: '20000000-0000-4000-8000-000000000004',
    name_en: 'Streetlight Failure',
    name_te: 'వీధి దీపాలు',
    name_hi: 'स्ट्रीट लाइट खराब',
    keywords: [
      'streetlight',
      'street light',
      'street lamp',
      'bulb',
      'led light',
      'dark street',
      'lamp post',
      'veedhi deepam',
      'vidhi dipam',
      'deepam',
      'light pole',
      'street bulb',
      'gali light',
      'batti',
      'khamba light',
      'వీధి దీపం',
      'వీధి దీపాలు',
      'దీపం',
      'లైట్లు',
      'स्ट्रीट लाइट',
      'गली की लाइट',
      'बल्ब',
      'अंधेरा',
    ],
  },
  {
    id: '30000000-0000-4000-8000-000000000004',
    department_id: '20000000-0000-4000-8000-000000000004',
    name_en: 'Electricity Outage',
    name_te: 'విద్యుత్ అంతరాయం',
    name_hi: 'बिजली कटौती',
    keywords: [
      'electricity',
      'power cut',
      'power outage',
      'blackout',
      'transformer',
      'voltage',
      'electric wire',
      'meter',
      'current',
      'karent',
      'karrent',
      'vidyut',
      'bijli',
      'bijlee',
      'transfarmer',
      'wire',
      'line cut',
      'కరెంట్',
      'కరెంటు',
      'విద్యుత్',
      'ట్రాన్స్ఫార్మర్',
      'తీగ',
      'వోల్టేజ్',
      'बिजली',
      'ट्रांसफार्मर',
      'बिजली गुल',
      'तार',
      'वोल्टेज',
      'करंट',
    ],
  },
  {
    id: '30000000-0000-4000-8000-000000000005',
    department_id: '20000000-0000-4000-8000-000000000005',
    name_en: 'Ration Card & PDS',
    name_te: 'రేషన్ కార్డు & బియ్యం',
    name_hi: 'राशन कार्ड एवं पीडीएस',
    keywords: [
      'ration',
      'ration card',
      'pds',
      'fair price shop',
      'rice',
      'wheat',
      'kerosene',
      'dealer',
      'rashan',
      'biyyam',
      'chawal',
      'gehu',
      'kotedar',
      'ration shop',
      'రేషన్',
      'రేషన్ కార్డు',
      'బియ్యం',
      'డీలర్',
      'పౌర సరఫరా',
      'राशन',
      'राशन कार्ड',
      'चावल',
      'गेहूं',
      'डीलर',
      'कोटा',
    ],
  },
  {
    id: '30000000-0000-4000-8000-000000000006',
    department_id: '20000000-0000-4000-8000-000000000006',
    name_en: 'Pension Delay',
    name_te: 'పెన్షన్ ఆలస్యం',
    name_hi: 'पेंशन में देरी',
    keywords: [
      'pension',
      'old age pension',
      'widow pension',
      'disability pension',
      'aasara',
      'allowance',
      'pinchan',
      'vruddha',
      'vidhwa',
      'budhapa pension',
      'పెన్షన్',
      'పింఛను',
      'వృద్ధాప్య',
      'వితంతు',
      'पेंशन',
      'वृद्धावस्था पेंशन',
      'विधवा पेंशन',
      'विकलांग पेंशन',
    ],
  },
  {
    id: '30000000-0000-4000-8000-000000000007',
    department_id: '20000000-0000-4000-8000-000000000007',
    name_en: 'School Building & Facilities',
    name_te: 'పాఠశాల భవనం & వసతులు',
    name_hi: 'स्कूल भवन एवं सुविधाएं',
    keywords: [
      'school',
      'school building',
      'classroom',
      'bench',
      'school roof',
      'school toilet',
      'teacher',
      'midday meal',
      'badi',
      'pathashala',
      'vidyalaya',
      'madhyanha bhojan',
      'బడి',
      'పాఠశాల',
      'తరగతి గది',
      'పైకప్పు',
      'ఉపాధ్యాయుడు',
      'स्कूल',
      'विद्यालय',
      'कक्षा',
      'छत',
      'मध्याह्न भोजन',
      'शिक्षक',
    ],
  },
  {
    id: '30000000-0000-4000-8000-000000000008',
    department_id: '20000000-0000-4000-8000-000000000007',
    name_en: 'Hospital & PHC Staff',
    name_te: 'ఆసుపత్రి & సిబ్బంది',
    name_hi: 'अस्पताल एवं स्वास्थ्य कर्मी',
    keywords: [
      'hospital',
      'phc',
      'clinic',
      'doctor',
      'nurse',
      'medicine',
      'ambulance',
      'health center',
      'asha',
      'asupatri',
      'aspatal',
      'dawakhana',
      'daktar',
      'dawai',
      'mandulu',
      'ఆసుపత్రి',
      'వైద్యశాల',
      'డాక్టర్',
      'నర్సు',
      'మందులు',
      'అంబులెన్స్',
      'अस्पताल',
      'प्राथमिक स्वास्थ्य केंद्र',
      'डॉक्टर',
      'नर्स',
      'दवाई',
      'एम्बुलेंस',
    ],
  },
];

// 6 levels per department (36 fictional officer rows total)
export const FICTIONAL_OFFICERS: SeedOfficer[] = [
  // Primary Level 1 field officers (compatible with routing tests)
  {
    id: '40000000-0000-4000-8000-000000000001',
    department_id: '20000000-0000-4000-8000-000000000002',
    jurisdiction_id: '10000000-0000-4000-8000-000000001001',
    level: 1,
    designation: 'A. Venkatarao (Fictional) — Village Water Technician',
    email: 'water.l1.chintalapudi@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000002',
    department_id: '20000000-0000-4000-8000-000000000001',
    jurisdiction_id: '10000000-0000-4000-8000-000000000100',
    level: 1,
    designation: 'K. Srinivasulu (Fictional) — Mandal Roads Junior Engineer',
    email: 'roads.l1.kothapalle@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000004',
    department_id: '20000000-0000-4000-8000-000000000004',
    jurisdiction_id: '10000000-0000-4000-8000-000000000100',
    level: 1,
    designation: 'M. Ramesh Babu (Fictional) — Mandal Electricity Line Inspector',
    email: 'power.l1.kothapalle@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000005',
    department_id: '20000000-0000-4000-8000-000000000005',
    jurisdiction_id: '10000000-0000-4000-8000-000000000100',
    level: 1,
    designation: 'S. Anitha (Fictional) — Mandal Civil Supplies Inspector',
    email: 'ration.l1.kothapalle@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000006',
    department_id: '20000000-0000-4000-8000-000000000006',
    jurisdiction_id: '10000000-0000-4000-8000-000000000100',
    level: 1,
    designation: 'R. Kavitha (Fictional) — Mandal Welfare Officer',
    email: 'welfare.l1.kothapalle@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000007',
    department_id: '20000000-0000-4000-8000-000000000007',
    jurisdiction_id: '10000000-0000-4000-8000-000000000010',
    level: 1,
    designation: 'Dr. P. Madhavi (Fictional) — District Education & Health Field Officer',
    email: 'eduhealth.l1.nallamala@example.test',
    office_type: 'officer',
  },

  // Level 2 officers (one per department)
  {
    id: '40000000-0000-4000-8000-000000000011',
    department_id: '20000000-0000-4000-8000-000000000001',
    jurisdiction_id: '10000000-0000-4000-8000-000000000010',
    level: 2,
    designation: 'V. Prasad (Fictional) — Deputy Executive Engineer (Roads)',
    email: 'roads.l2@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000012',
    department_id: '20000000-0000-4000-8000-000000000002',
    jurisdiction_id: '10000000-0000-4000-8000-000000000100',
    level: 2,
    designation: 'B. Padmavathi (Fictional) — Mandal Water Supply Supervisor',
    email: 'water.l2@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000014',
    department_id: '20000000-0000-4000-8000-000000000004',
    jurisdiction_id: '10000000-0000-4000-8000-000000000010',
    level: 2,
    designation: 'G. Kishore (Fictional) — Sub-Division Electricity Engineer',
    email: 'power.l2@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000015',
    department_id: '20000000-0000-4000-8000-000000000005',
    jurisdiction_id: '10000000-0000-4000-8000-000000000010',
    level: 2,
    designation: 'T. Naga Raju (Fictional) — Assistant Civil Supplies Officer',
    email: 'ration.l2@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000016',
    department_id: '20000000-0000-4000-8000-000000000006',
    jurisdiction_id: '10000000-0000-4000-8000-000000000010',
    level: 2,
    designation: 'L. Sunitha (Fictional) — Mandal Parishad Development Officer',
    email: 'welfare.l2@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000017',
    department_id: '20000000-0000-4000-8000-000000000007',
    jurisdiction_id: '10000000-0000-4000-8000-000000000010',
    level: 2,
    designation: 'N. Harish (Fictional) — Deputy District Education & Health Officer',
    email: 'eduhealth.l2@example.test',
    office_type: 'officer',
  },

  // Level 3 District Officers (one per department)
  {
    id: '40000000-0000-4000-8000-000000000021',
    department_id: '20000000-0000-4000-8000-000000000001',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 3,
    designation: 'E. Satyanarayana (Fictional) — District Superintending Engineer (Roads)',
    email: 'roads.l3@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000022',
    department_id: '20000000-0000-4000-8000-000000000002',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 3,
    designation: 'C. Bhaskar (Fictional) — District Rural Water Engineer',
    email: 'water.l3@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000024',
    department_id: '20000000-0000-4000-8000-000000000004',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 3,
    designation: 'D. Rajesh (Fictional) — District Electricity Circle Superintendent',
    email: 'power.l3@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000025',
    department_id: '20000000-0000-4000-8000-000000000005',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 3,
    designation: 'J. Swathi (Fictional) — District Civil Supplies Officer',
    email: 'ration.l3@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000026',
    department_id: '20000000-0000-4000-8000-000000000006',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 3,
    designation: 'P. Indira (Fictional) — District Social Welfare Officer',
    email: 'welfare.l3@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000027',
    department_id: '20000000-0000-4000-8000-000000000007',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 3,
    designation: 'Dr. K. Murali (Fictional) — District Education & Medical Nodal Officer',
    email: 'eduhealth.l3@example.test',
    office_type: 'officer',
  },

  // Level 4 Head of Department (one per department)
  {
    id: '40000000-0000-4000-8000-000000000031',
    department_id: '20000000-0000-4000-8000-000000000001',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 4,
    designation: 'Smt. R. Vasundhara (Fictional) — Engineer-in-Chief, Roads & Buildings',
    email: 'roads.hod@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000032',
    department_id: '20000000-0000-4000-8000-000000000002',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 4,
    designation: 'Sri N. Subba Rao (Fictional) — Chief Engineer, Rural Water Supply',
    email: 'water.hod@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000034',
    department_id: '20000000-0000-4000-8000-000000000004',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 4,
    designation: 'Sri Y. Prabhakar (Fictional) — Managing Director, Rural Power Utility',
    email: 'power.hod@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000035',
    department_id: '20000000-0000-4000-8000-000000000005',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 4,
    designation: 'Smt. M. Jyothi (Fictional) — Commissioner, Civil Supplies',
    email: 'ration.hod@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000036',
    department_id: '20000000-0000-4000-8000-000000000006',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 4,
    designation: 'Sri B. Gopal (Fictional) — Director, Social Welfare & Pensions',
    email: 'welfare.hod@example.test',
    office_type: 'officer',
  },
  {
    id: '40000000-0000-4000-8000-000000000037',
    department_id: '20000000-0000-4000-8000-000000000007',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 4,
    designation: 'Dr. S. Lakshmi (Fictional) — Commissioner, Education & Rural Health',
    email: 'eduhealth.hod@example.test',
    office_type: 'officer',
  },

  // Level 5 Minister's Office contacts (one per department)
  {
    id: '40000000-0000-4000-8000-000000000051',
    department_id: '20000000-0000-4000-8000-000000000001',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 5,
    designation: "Minister's Office — Roads & Infrastructure Desk (Fictional)",
    email: 'minister.roads@example.test',
    office_type: 'minister_office',
  },
  {
    id: '40000000-0000-4000-8000-000000000052',
    department_id: '20000000-0000-4000-8000-000000000002',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 5,
    designation: "Minister's Office — Rural Water Supply Desk (Fictional)",
    email: 'minister.water@example.test',
    office_type: 'minister_office',
  },
  {
    id: '40000000-0000-4000-8000-000000000054',
    department_id: '20000000-0000-4000-8000-000000000004',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 5,
    designation: "Minister's Office — Energy Desk (Fictional)",
    email: 'minister.power@example.test',
    office_type: 'minister_office',
  },
  {
    id: '40000000-0000-4000-8000-000000000055',
    department_id: '20000000-0000-4000-8000-000000000005',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 5,
    designation: "Minister's Office — Civil Supplies Desk (Fictional)",
    email: 'minister.ration@example.test',
    office_type: 'minister_office',
  },
  {
    id: '40000000-0000-4000-8000-000000000056',
    department_id: '20000000-0000-4000-8000-000000000006',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 5,
    designation: "Minister's Office — Social Welfare Desk (Fictional)",
    email: 'minister.welfare@example.test',
    office_type: 'minister_office',
  },
  {
    id: '40000000-0000-4000-8000-000000000057',
    department_id: '20000000-0000-4000-8000-000000000007',
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 5,
    designation: "Minister's Office — Education & Health Desk (Fictional)",
    email: 'minister.eduhealth@example.test',
    office_type: 'minister_office',
  },

  // Level 6 Chief Minister's Office contacts
  {
    id: '40000000-0000-4000-8000-000000000060',
    department_id: null,
    jurisdiction_id: '10000000-0000-4000-8000-000000000001',
    level: 6,
    designation: "Chief Minister's Grievance Cell — General Desk (Fictional)",
    email: 'cm.grievance@example.test',
    office_type: 'cm_office',
  },
];

// 3 Fictional Opted-in Media Contacts
export const FICTIONAL_MEDIA_CONTACTS: SeedMediaContact[] = [
  {
    id: '50000000-0000-4000-8000-000000000001',
    name: 'Gramin Sandesh Desk (Fictional)',
    email: 'desk.sandesh@example.test',
    opted_in: true,
  },
  {
    id: '50000000-0000-4000-8000-000000000002',
    name: 'Deccan Rural Dispatch (Fictional)',
    email: 'rural.dispatch@example.test',
    opted_in: true,
  },
  {
    id: '50000000-0000-4000-8000-000000000003',
    name: 'Palle Velugu Weekly (Fictional)',
    email: 'palle.velugu@example.test',
    opted_in: true,
  },
];

const SAMPLE_TITLES = [
  'Handpump near primary school dry',
  'Main approach road potholes causing accidents',
  'Transformer fuse blown in East Colony',
  'Streetlights off near bus stand',
  'Ration dealer closed shop for 4 days',
  'Widow pension delayed for 3 months',
  'School classroom roof leaking in rain',
  'No doctor at village PHC since Monday',
  'Drinking water pipeline leakage near tank',
  'Culvert washed out after heavy rain',
];

export function buildSeedGrievances(now = new Date()): SeedGrievanceSample[] {
  const villages = FICTIONAL_JURISDICTIONS.filter((j) => j.type === 'village');
  const statuses: SeedGrievanceSample['status'][] = [
    'open',
    'in_progress',
    'need_info',
    'resolved',
    'closed',
    'public_disclosure',
  ];
  const languages: Array<'en' | 'hi' | 'te'> = ['en', 'te', 'hi'];
  const slaByLevel: Record<number, number> = { 1: 7, 2: 7, 3: 7, 4: 45, 5: 60, 6: 30 };

  const samples: SeedGrievanceSample[] = [];
  for (let i = 1; i <= 40; i++) {
    // Guarantee deterministic GS-2026-000001 (open Water L1) & GS-2026-000002 (public_disclosure Road L6)
    const cat =
      i === 1
        ? FICTIONAL_CATEGORIES[1]!
        : i === 2
          ? FICTIONAL_CATEGORIES[0]!
          : FICTIONAL_CATEGORIES[(i - 1) % FICTIONAL_CATEGORIES.length]!;
    const village =
      i === 1 ? villages[0]! : i === 2 ? villages[1]! : villages[(i - 1) % villages.length]!;
    const status =
      i === 1 ? 'open' : i === 2 ? 'public_disclosure' : statuses[(i - 1) % statuses.length]!;
    const language = languages[(i - 1) % languages.length]!;

    const level = i === 1 ? 1 : status === 'public_disclosure' ? 6 : Math.min(6, ((i - 1) % 6) + 1);

    const officer =
      FICTIONAL_OFFICERS.find(
        (o) =>
          o.level === level && (o.department_id === cat.department_id || o.department_id === null),
      ) ?? FICTIONAL_OFFICERS[0]!;

    const daysAgoEntered = i === 1 ? 3 : status === 'public_disclosure' ? 38 : ((i * 2) % 9) + 1;
    const levelEnteredAt = subDays(now, daysAgoEntered);
    const slaDays = slaByLevel[level] ?? 7;
    const dueAt = addDays(levelEnteredAt, slaDays);
    const createdAt = subDays(levelEnteredAt, (level - 1) * 7);
    const titleBase =
      i === 1
        ? 'Handpump repair near primary school'
        : i === 2
          ? 'Main approach road culvert washout'
          : SAMPLE_TITLES[(i - 1) % SAMPLE_TITLES.length]!;
    const descriptionText =
      i === 1
        ? 'Handpump near primary school has no water.'
        : i === 2
          ? 'Approach road culvert washed out after rains.'
          : `${titleBase} reported in ${village.name} for category ${cat.name_en}.`;

    const code = `GS-2026-${String(i).padStart(6, '0')}`;
    const events: SeedGrievanceSample['events'] = [
      {
        id: `seed-evt-${i}-1`,
        type: 'created',
        from_level: null,
        to_level: 1,
        note: 'Citizen submitted grievance',
        created_at: createdAt,
      },
      {
        id: `seed-evt-${i}-2`,
        type: 'assigned',
        from_level: null,
        to_level: 1,
        note: 'Assigned to Level 1 officer',
        created_at: createdAt,
      },
    ];

    for (let lvl = 1; lvl < level; lvl++) {
      events.push({
        id: `seed-evt-${i}-esc-${lvl}`,
        type: 'escalated',
        from_level: lvl,
        to_level: lvl + 1,
        note: `Escalated from Level ${lvl} to Level ${lvl + 1} after SLA expiry`,
        created_at: addDays(createdAt, lvl * 7),
      });
    }

    if (status === 'resolved' || status === 'closed') {
      events.push({
        id: `seed-evt-${i}-res`,
        type: 'resolved',
        from_level: level,
        to_level: level,
        note: 'Field verification completed and issue resolved.',
        created_at: subDays(now, 1),
      });
    } else if (status === 'public_disclosure') {
      events.push({
        id: `seed-evt-${i}-pub`,
        type: 'media_alert',
        from_level: 6,
        to_level: null,
        note: 'Moved to public_disclosure after exceeding Level 6 deadline.',
        created_at: subDays(now, 5),
      });
    }

    samples.push({
      id: `70000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
      public_code: code,
      citizen_id: `60000000-0000-4000-8000-${String(((i - 1) % 5) + 1).padStart(12, '0')}`,
      category_id: cat.id,
      department_id: cat.department_id,
      jurisdiction_id: village.id,
      title: i <= 2 ? titleBase : `${titleBase} (${village.name})`,
      description: descriptionText,
      language,
      status,
      current_level: level,
      current_officer_id: officer.id,
      supporter_count: i === 1 ? 1 : (i % 4) + 1,
      level_entered_at: levelEnteredAt,
      due_at: dueAt,
      sla_paused_at: status === 'need_info' ? subDays(now, 1) : null,
      resolved_at: status === 'resolved' || status === 'closed' ? subDays(now, 1) : null,
      public_disclosed_at: status === 'public_disclosure' ? subDays(now, 5) : null,
      created_at: createdAt,
      events,
    });
  }

  return samples;
}
