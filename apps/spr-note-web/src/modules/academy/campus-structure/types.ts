export type CampusHubTabId = 'academies' | 'branches' | 'academic_years';

export interface BranchMetrics {
  total_branches: number;
  main_campuses: number;
  sub_branches: number;
  total_capacity: number;
  total_sections?: number;
  total_students?: number;
  active_in_charges: number;
}

export interface InstitutionMetrics {
  total_institutions: number;
  verified_institutions: number;
  total_active_students: number;
  total_staff: number;
}

export interface AcademicYearMetrics {
  total_years: number;
  active_year_name: string;
  total_terms: number;
  avg_terms_per_year: string | number;
}

export interface EffectiveCampusQuotas {
  maxInstitutions: number;
  maxBranches: number;
  multiAcademy: boolean;
  multiBranch: boolean;
}
