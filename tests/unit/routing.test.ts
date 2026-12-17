import { describe, expect, it, vi } from 'vitest';
import {
  FICTIONAL_CATEGORIES,
  FICTIONAL_JURISDICTIONS,
  FICTIONAL_OFFICERS,
} from '@/lib/data/fictional-seed';
import {
  findLevel1Officer,
  LOW_CONFIDENCE_THRESHOLD,
  routeGrievance,
  type RoutingData,
} from '@/server/routing';

const seedData: RoutingData = {
  categories: FICTIONAL_CATEGORIES,
  jurisdictions: FICTIONAL_JURISDICTIONS,
  officers: FICTIONAL_OFFICERS,
};

const CHINTALAPUDI_VILLAGE = '10000000-0000-4000-8000-000000001001';
const VEMPALLE_VILLAGE = '10000000-0000-4000-8000-000000001002';

const CAT = {
  ROAD: '30000000-0000-4000-8000-000000000001',
  WATER: '30000000-0000-4000-8000-000000000002',
  STREETLIGHT: '30000000-0000-4000-8000-000000000003',
  ELECTRICITY: '30000000-0000-4000-8000-000000000004',
  RATION: '30000000-0000-4000-8000-000000000005',
  PENSION: '30000000-0000-4000-8000-000000000006',
  SCHOOL: '30000000-0000-4000-8000-000000000007',
  HOSPITAL: '30000000-0000-4000-8000-000000000008',
} as const;

const OFFICER = {
  WATER_VILLAGE: '40000000-0000-4000-8000-000000000001',
  ROAD_MANDAL: '40000000-0000-4000-8000-000000000002',
  POWER_MANDAL: '40000000-0000-4000-8000-000000000004',
  RATION_MANDAL: '40000000-0000-4000-8000-000000000005',
  WELFARE_MANDAL: '40000000-0000-4000-8000-000000000006',
  SCHOOL_DISTRICT: '40000000-0000-4000-8000-000000000007',
} as const;

describe('routeGrievance — multilingual village complaint classification', () => {
  const multilingualCases: Array<{
    id: number;
    label: string;
    description: string;
    expectedCategoryId: string;
    expectedOfficerId: string;
  }> = [
    // 1-3: Road damage (EN, HI, TE)
    {
      id: 1,
      label: 'Road damage (EN)',
      description: 'Deep potholes on the main road near Chintalapudi bus stop.',
      expectedCategoryId: CAT.ROAD,
      expectedOfficerId: OFFICER.ROAD_MANDAL,
    },
    {
      id: 2,
      label: 'Road damage (HI)',
      description: 'हमारे गाँव की सड़क में बड़े गड्ढे हैं और रास्ता टूट गया है।',
      expectedCategoryId: CAT.ROAD,
      expectedOfficerId: OFFICER.ROAD_MANDAL,
    },
    {
      id: 3,
      label: 'Road damage (TE)',
      description: 'మా ఊరి రోడ్డుపై పెద్ద గుంతలు ఉన్నాయి, నడవడం కష్టంగా ఉంది.',
      expectedCategoryId: CAT.ROAD,
      expectedOfficerId: OFFICER.ROAD_MANDAL,
    },

    // 4-6: Drinking water (EN, HI, TE)
    {
      id: 4,
      label: 'Drinking water (EN)',
      description: 'Village borewell and handpump have been dry for 5 days.',
      expectedCategoryId: CAT.WATER,
      expectedOfficerId: OFFICER.WATER_VILLAGE,
    },
    {
      id: 5,
      label: 'Drinking water (HI)',
      description: 'हैंडपंप खराब है और नल से पीने का पानी नहीं आ रहा है।',
      expectedCategoryId: CAT.WATER,
      expectedOfficerId: OFFICER.WATER_VILLAGE,
    },
    {
      id: 6,
      label: 'Drinking water (TE)',
      description: 'మా కాలనీలో బోరు మరియు నల్లా పనిచేయడం లేదు, తాగునీరు రావడం లేదు.',
      expectedCategoryId: CAT.WATER,
      expectedOfficerId: OFFICER.WATER_VILLAGE,
    },

    // 7-9: Streetlight (EN, HI, TE -> routed to Electricity department L1)
    {
      id: 7,
      label: 'Streetlight (EN)',
      description: 'Three street light bulbs near temple lane are not working.',
      expectedCategoryId: CAT.STREETLIGHT,
      expectedOfficerId: OFFICER.POWER_MANDAL,
    },
    {
      id: 8,
      label: 'Streetlight (HI)',
      description: 'गली की स्ट्रीट लाइट और बल्ब खराब हैं, रात में बहुत अंधेरा रहता है।',
      expectedCategoryId: CAT.STREETLIGHT,
      expectedOfficerId: OFFICER.POWER_MANDAL,
    },
    {
      id: 9,
      label: 'Streetlight (TE)',
      description: 'మా వీధిలో వీధి దీపాలు వెలగడం లేదు, రాత్రి చీకటిగా ఉంది.',
      expectedCategoryId: CAT.STREETLIGHT,
      expectedOfficerId: OFFICER.POWER_MANDAL,
    },

    // 10-12: Electricity outage (EN, HI, TE)
    {
      id: 10,
      label: 'Electricity outage (EN)',
      description: 'Power cut since yesterday after the transformer sparked.',
      expectedCategoryId: CAT.ELECTRICITY,
      expectedOfficerId: OFFICER.POWER_MANDAL,
    },
    {
      id: 11,
      label: 'Electricity outage (HI)',
      description: 'ट्रांसफार्मर जल गया है और दो दिन से बिजली गुल है।',
      expectedCategoryId: CAT.ELECTRICITY,
      expectedOfficerId: OFFICER.POWER_MANDAL,
    },
    {
      id: 12,
      label: 'Electricity outage (TE with ZWNJ)',
      description: 'ట్రాన్స్‌ఫార్మర్ పాడైంది, ఉదయం నుండి కరెంటు లేదు.',
      expectedCategoryId: CAT.ELECTRICITY,
      expectedOfficerId: OFFICER.POWER_MANDAL,
    },

    // 13-15: Ration card (EN, HI, TE)
    {
      id: 13,
      label: 'Ration card (EN)',
      description: 'Fair price shop dealer refused rice on our ration card.',
      expectedCategoryId: CAT.RATION,
      expectedOfficerId: OFFICER.RATION_MANDAL,
    },
    {
      id: 14,
      label: 'Ration card (HI)',
      description: 'कोटेदार राशन कार्ड पर चावल और गेहूं नहीं दे रहा है।',
      expectedCategoryId: CAT.RATION,
      expectedOfficerId: OFFICER.RATION_MANDAL,
    },
    {
      id: 15,
      label: 'Ration card (TE)',
      description: 'రేషన్ డీలర్ మా రేషన్ కార్డుకు బియ్యం ఇవ్వడం లేదు.',
      expectedCategoryId: CAT.RATION,
      expectedOfficerId: OFFICER.RATION_MANDAL,
    },

    // 16-18: Pension delay (EN, HI, TE)
    {
      id: 16,
      label: 'Pension delay (EN)',
      description: 'Widow pension has not been credited for three months.',
      expectedCategoryId: CAT.PENSION,
      expectedOfficerId: OFFICER.WELFARE_MANDAL,
    },
    {
      id: 17,
      label: 'Pension delay (HI)',
      description: 'दादी की वृद्धावस्था पेंशन तीन महीने से नहीं आई है।',
      expectedCategoryId: CAT.PENSION,
      expectedOfficerId: OFFICER.WELFARE_MANDAL,
    },
    {
      id: 18,
      label: 'Pension delay (TE)',
      description: 'మా అమ్మగారి వృద్ధాప్య పెన్షన్ మూడు నెలలుగా రాలేదు.',
      expectedCategoryId: CAT.PENSION,
      expectedOfficerId: OFFICER.WELFARE_MANDAL,
    },

    // 19-21: School building (EN, HI, TE)
    {
      id: 19,
      label: 'School building (EN)',
      description: 'Government school roof is leaking inside the classroom.',
      expectedCategoryId: CAT.SCHOOL,
      expectedOfficerId: OFFICER.SCHOOL_DISTRICT,
    },
    {
      id: 20,
      label: 'School building (HI with competing water keyword)',
      description: 'सरकारी स्कूल की कक्षा की छत से पानी टपकता है।',
      expectedCategoryId: CAT.SCHOOL,
      expectedOfficerId: OFFICER.SCHOOL_DISTRICT,
    },
    {
      id: 21,
      label: 'School building (TE)',
      description: 'ప్రభుత్వ పాఠశాల తరగతి గది పైకప్పు కూలిపోయే స్థితిలో ఉంది.',
      expectedCategoryId: CAT.SCHOOL,
      expectedOfficerId: OFFICER.SCHOOL_DISTRICT,
    },

    // 22-24: Hospital staff (EN, HI, TE -> Education / Health L1)
    {
      id: 22,
      label: 'Hospital staff (EN)',
      description: 'No doctor or nurse available at the village PHC clinic.',
      expectedCategoryId: CAT.HOSPITAL,
      expectedOfficerId: OFFICER.SCHOOL_DISTRICT,
    },
    {
      id: 23,
      label: 'Hospital staff (HI)',
      description: 'गाँव के अस्पताल में डॉक्टर और नर्स नहीं रहते, दवाई भी नहीं मिलती।',
      expectedCategoryId: CAT.HOSPITAL,
      expectedOfficerId: OFFICER.SCHOOL_DISTRICT,
    },
    {
      id: 24,
      label: 'Hospital staff (TE)',
      description: 'గ్రామ ఆసుపత్రిలో డాక్టర్ మరియు నర్సు లేరు, మందులు కూడా లేవు.',
      expectedCategoryId: CAT.HOSPITAL,
      expectedOfficerId: OFFICER.SCHOOL_DISTRICT,
    },
  ];

  it.each(multilingualCases)(
    '#$id routes $label accurately with confidence >= 0.5',
    async ({ description, expectedCategoryId, expectedOfficerId }) => {
      const result = await routeGrievance(
        {
          description,
          village_jurisdiction_id: CHINTALAPUDI_VILLAGE,
        },
        { data: seedData, llmRoutingEnabled: false },
      );

      expect(result.category_id).toBe(expectedCategoryId);
      expect(result.assigned_officer_id).toBe(expectedOfficerId);
      expect(result.confidence).toBeGreaterThanOrEqual(LOW_CONFIDENCE_THRESHOLD);
      expect(result.needs_confirmation).toBe(false);
      expect(result.matched_keywords.length).toBeGreaterThan(0);
      expect(result.reasoning.length).toBeGreaterThan(10);
    },
  );

  it('#25 handles transliteration and spelling typos (karent + transfarmer)', async () => {
    const result = await routeGrievance(
      {
        description: 'Vempalle me karent aur transfarmer 2 din se kharab hai',
        village_jurisdiction_id: VEMPALLE_VILLAGE,
      },
      { data: seedData, llmRoutingEnabled: false },
    );

    expect(result.category_id).toBe(CAT.ELECTRICITY);
    expect(result.confidence).toBeGreaterThanOrEqual(LOW_CONFIDENCE_THRESHOLD);
    expect(result.assigned_officer_id).toBe(OFFICER.POWER_MANDAL);
  });

  it('#26 flags ambiguous multi-category text (< 0.5 confidence) and returns top 3 candidates', async () => {
    const result = await routeGrievance(
      {
        description: 'Water near the main road',
        village_jurisdiction_id: CHINTALAPUDI_VILLAGE,
      },
      { data: seedData, llmRoutingEnabled: false },
    );

    expect(result.confidence).toBeLessThan(LOW_CONFIDENCE_THRESHOLD);
    expect(result.needs_confirmation).toBe(true);
    expect(result.top_candidates).toHaveLength(3);
  });

  it('#27 flags out-of-vocabulary indirect phrasing with 0 confidence for user confirmation', async () => {
    const result = await routeGrievance(
      {
        description: 'At night nobody can walk safely in our colony',
        village_jurisdiction_id: CHINTALAPUDI_VILLAGE,
      },
      { data: seedData, llmRoutingEnabled: false },
    );

    expect(result.confidence).toBe(0);
    expect(result.matched_keywords).toEqual([]);
    expect(result.needs_confirmation).toBe(true);
    expect(result.top_candidates).toHaveLength(3);
  });

  it('#28 honors explicit category_id selected by user with confidence 1', async () => {
    const result = await routeGrievance(
      {
        description: 'Please fix this issue urgently',
        category_id: CAT.PENSION,
        village_jurisdiction_id: CHINTALAPUDI_VILLAGE,
      },
      { data: seedData, llmRoutingEnabled: false },
    );

    expect(result.category_id).toBe(CAT.PENSION);
    expect(result.confidence).toBe(1);
    expect(result.needs_confirmation).toBe(false);
    expect(result.assigned_officer_id).toBe(OFFICER.WELFARE_MANDAL);
    expect(result.reasoning).toContain('User explicitly selected');
  });

  it('#29 walks jurisdictions tree up from village -> mandal -> district and guards missing jurisdictions', () => {
    // 0 hops: Village water officer in Chintalapudi
    const waterLookup = findLevel1Officer(
      CHINTALAPUDI_VILLAGE,
      '20000000-0000-4000-8000-000000000002',
      seedData.jurisdictions,
      seedData.officers,
    );
    expect(waterLookup.officer?.id).toBe(OFFICER.WATER_VILLAGE);
    expect(waterLookup.hops).toBe(0);

    // 1 hop: Vempalle has no village water officer -> falls back to null (no mandal water officer),
    // while Road Damage walks up 1 hop to Mandal Roads officer
    const roadLookup = findLevel1Officer(
      VEMPALLE_VILLAGE,
      '20000000-0000-4000-8000-000000000001',
      seedData.jurisdictions,
      seedData.officers,
    );
    expect(roadLookup.officer?.id).toBe(OFFICER.ROAD_MANDAL);
    expect(roadLookup.hops).toBe(1);

    // 2 hops: School walks village -> mandal -> district
    const schoolLookup = findLevel1Officer(
      CHINTALAPUDI_VILLAGE,
      '20000000-0000-4000-8000-000000000007',
      seedData.jurisdictions,
      seedData.officers,
    );
    expect(schoolLookup.officer?.id).toBe(OFFICER.SCHOOL_DISTRICT);
    expect(schoolLookup.hops).toBe(2);

    // Unknown village returns null safely
    const missingLookup = findLevel1Officer(
      '99999999-9999-4999-8999-999999999999',
      '20000000-0000-4000-8000-000000000001',
      seedData.jurisdictions,
      seedData.officers,
    );
    expect(missingLookup.officer).toBeNull();
  });

  it('#30 invokes optional LLM fallback only when LLM_ROUTING is true and confidence < 0.5', async () => {
    const mockFallback = vi.fn().mockResolvedValue({
      category_id: CAT.STREETLIGHT,
      confidence: 0.84,
      reasoning: 'Colony darkness at night implies missing streetlights',
    });

    // Offline mode: fallback must NOT be called
    const offlineResult = await routeGrievance(
      {
        description: 'At night nobody can walk safely in our colony',
        village_jurisdiction_id: CHINTALAPUDI_VILLAGE,
      },
      { data: seedData, llmRoutingEnabled: false, llmFallback: mockFallback },
    );
    expect(mockFallback).not.toHaveBeenCalled();
    expect(offlineResult.needs_confirmation).toBe(true);

    // LLM_ROUTING=true: fallback resolves low-confidence case
    const llmResult = await routeGrievance(
      {
        description: 'At night nobody can walk safely in our colony',
        village_jurisdiction_id: CHINTALAPUDI_VILLAGE,
      },
      { data: seedData, llmRoutingEnabled: true, llmFallback: mockFallback },
    );
    expect(mockFallback).toHaveBeenCalledTimes(1);
    expect(llmResult.category_id).toBe(CAT.STREETLIGHT);
    expect(llmResult.confidence).toBe(0.84);
    expect(llmResult.needs_confirmation).toBe(false);
    expect(llmResult.assigned_officer_id).toBe(OFFICER.POWER_MANDAL);
  });
});
