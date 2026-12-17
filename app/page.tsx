import dynamic from 'next/dynamic';
import { HeroSection } from '@/components/landing/HeroSection';
import { LiveDemoSection } from '@/components/landing/LiveDemoSection';
import { ProblemSection } from '@/components/landing/ProblemSection';
import { RoadmapSection } from '@/components/landing/RoadmapSection';
import { SolutionSection } from '@/components/landing/SolutionSection';
import { FICTIONAL_CATEGORIES } from '@/lib/data/fictional-seed';
import { getStaffWorkspaceStore, listSlaPolicies } from '@/server/staff-service';

const HowItWorksStepper = dynamic(() =>
  import('@/components/landing/HowItWorksStepper').then((m) => m.HowItWorksStepper),
);
const InteractiveLadderSection = dynamic(() =>
  import('@/components/landing/InteractiveLadderSection').then((m) => m.InteractiveLadderSection),
);
const ArchitectureDiagramSection = dynamic(() =>
  import('@/components/landing/ArchitectureDiagramSection').then(
    (m) => m.ArchitectureDiagramSection,
  ),
);

export default async function HomePage() {
  const store = getStaffWorkspaceStore();
  const policies = listSlaPolicies(store);
  const firstCategoryId = FICTIONAL_CATEGORIES[0]?.id;
  const policyDurations = policies
    .filter((p) => p.category_id === firstCategoryId)
    .map((p) => ({ level: p.level, slaDays: p.sla_days }));

  return (
    <main id="main-content" className="flex flex-col">
      <HeroSection />
      <ProblemSection />
      <SolutionSection />
      <HowItWorksStepper />
      <InteractiveLadderSection policyDurations={policyDurations} />
      <ArchitectureDiagramSection />
      <LiveDemoSection />
      <RoadmapSection />
    </main>
  );
}
