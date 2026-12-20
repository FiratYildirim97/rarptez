export enum SurgicalTechnique {
  HOOD = "HOOD",
  STANDART = "STANDART"
}

export type DataPeriod = "Retrospektif" | "Prospektif";

export type ASAScore = "I" | "II" | "III" | "IV";

export type MRILesionLocation = "Anterior" | "Posterior" | "Apeks" | "Çoklu" | "Lezyon yok";

export type ClinicalTStage = "cT1c" | "cT2a" | "cT2b" | "cT2c" | "cT3a" | "cT3b";

export type DamicoRisk = "Düşük" | "Orta" | "Yüksek";

export type NerveSparing = "Bilateral" | "Unilateral sağ" | "Unilateral sol" | "Yok";

export type ClavienDindo = "Yok" | "I" | "II" | "IIIa" | "IIIb" | "IVa" | "IVb" | "V";

export type PTStage = "pT2" | "pT3a" | "pT3b" | "pT4";

export type SurgicalMargin = "Negatif" | "Pozitif";

export type PSMLocation = "Apeks" | "Anterior" | "Posterior" | "Lateral" | "Baz/Mesane boynu";

export type PNStage = "pN0" | "pN1" | "pNx";

export type VisitMode = "Poliklinik" | "Telefon";

export type AdjuvantTreatment = "Yok" | "RT" | "ADT" | "RT+ADT";

export type ExclusionReason =
  | "Neoadjuvan tedavi"
  | "Pelvik RT öyküsü"
  | "Önceki prostat cerrahisi"
  | "Salvage RP"
  | "Preop inkontinans"
  | "Nörojenik mesane"
  | "Açığa geçiş"
  | "3. ay verisi yok"
  | "Diğer";

export const EXCLUSION_REASONS: ExclusionReason[] = [
  "Neoadjuvan tedavi",
  "Pelvik RT öyküsü",
  "Önceki prostat cerrahisi",
  "Salvage RP",
  "Preop inkontinans",
  "Nörojenik mesane",
  "Açığa geçiş",
  "3. ay verisi yok",
  "Diğer"
];

export const ASA_OPTIONS: ASAScore[] = ["I", "II", "III", "IV"];

export const MRI_LESION_LOCATIONS: MRILesionLocation[] = [
  "Anterior",
  "Posterior",
  "Apeks",
  "Çoklu",
  "Lezyon yok"
];

export const CLINICAL_T_STAGES: ClinicalTStage[] = [
  "cT1c",
  "cT2a",
  "cT2b",
  "cT2c",
  "cT3a",
  "cT3b"
];

export const DAMICO_OPTIONS: DamicoRisk[] = ["Düşük", "Orta", "Yüksek"];

export const ISUP_GRADE_OPTIONS: { value: number; label: string }[] = [
  { value: 1, label: "ISUP 1 (Gleason 3+3=6)" },
  { value: 2, label: "ISUP 2 (Gleason 3+4=7)" },
  { value: 3, label: "ISUP 3 (Gleason 4+3=7)" },
  { value: 4, label: "ISUP 4 (Gleason 4+4=8, 3+5, 5+3)" },
  { value: 5, label: "ISUP 5 (Gleason 9–10)" }
];

export const NERVE_SPARING_OPTIONS: NerveSparing[] = [
  "Bilateral",
  "Unilateral sağ",
  "Unilateral sol",
  "Yok"
];

export const CLAVIEN_DINDO_OPTIONS: ClavienDindo[] = [
  "Yok",
  "I",
  "II",
  "IIIa",
  "IIIb",
  "IVa",
  "IVb",
  "V"
];

export const PT_STAGE_OPTIONS: PTStage[] = ["pT2", "pT3a", "pT3b", "pT4"];

export const SURGICAL_MARGIN_OPTIONS: SurgicalMargin[] = ["Negatif", "Pozitif"];

export const PSM_LOCATION_OPTIONS: PSMLocation[] = [
  "Apeks",
  "Anterior",
  "Posterior",
  "Lateral",
  "Baz/Mesane boynu"
];

export const PN_STAGE_OPTIONS: PNStage[] = ["pN0", "pN1", "pNx"];

export const VISIT_MODE_OPTIONS: VisitMode[] = ["Poliklinik", "Telefon"];

export const ADJUVANT_OPTIONS: AdjuvantTreatment[] = ["Yok", "RT", "ADT", "RT+ADT"];

export const STUDY_TARGET_PER_GROUP = 73;
export const STUDY_CUTOFF_DATE = "2027-09-30";

export interface UpcomingOperation {
  id?: string;
  patient_name: string;
  protocol?: string | null;
  phone?: string | null;
  age?: number | null;
  op_date: string;
  surgeon?: string | null;
  notes?: string | null;
  source?: "FIREBASE" | "MANUAL" | "SUPABASE" | "SECONDARY_SUPABASE";
  status?: "SCHEDULED" | "COMPLETED" | "CANCELLED";
  created_at?: string;
}

export interface Patient {
  id?: string;

  // Kimlik & mevcut temel alanlar (dışa aktarımda varsayılan olarak gizlenir)
  patient_name: string;
  protocol?: string | null;
  phone?: string | null;
  op_date?: string | null;
  op_date_formatted?: string | null;

  // Çalışma bilgileri
  study_id?: string | null;
  data_period?: DataPeriod | null;
  consent_date?: string | null;
  group_name: "HOOD" | "STANDART"; // technique ile senkron tutulur (mevcut DB alanı)
  technique?: "HOOD" | "STANDART" | null;
  technique_reason?: string | null;
  surgeon?: string | null;
  included?: boolean | null;
  exclusion_reason?: ExclusionReason | string | null;

  // Preoperatif
  age?: number | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  bmi?: number | null;
  asa_score?: ASAScore | string | null;
  comorbidity_dm?: boolean | null;
  comorbidity_ht?: boolean | null;
  comorbidity_cad?: boolean | null;
  comorbidity_other?: string | null;
  comorbidity?: string | null; // Eski serbest metin (salt okunur)

  psa_preop?: number | null;
  prostate_volume?: number | null;
  pirads?: number | string | null;
  mri_lesion_location?: MRILesionLocation | string | null;
  clinical_t_stage?: ClinicalTStage | string | null;
  biopsy_isup?: number | string | null;
  damico?: DamicoRisk | string | null;
  preop_continence?: boolean | null;
  ipss_preop?: number | null;
  iief_preop?: number | null;

  // İntraoperatif
  console_time?: number | null;
  blood_loss?: number | null;
  transfusion?: number | null; // 0 = Hayır, 1 = Evet (mevcut DB alanı)
  nerve_sparing?: NerveSparing | string | null;
  bladder_neck_sparing?: boolean | null;
  lnd?: number | null; // 0 = Hayır, 1 = Evet (mevcut DB alanı)
  intraop_complication?: boolean | null;
  intraop_complication_note?: string | null;
  conversion_to_open?: boolean | null;

  // Postoperatif
  hospital_stay_days?: number | null;
  catheter_removal_date?: string | null;
  catheter_duration_days?: number | null; // Otomatik hesaplanır
  drain_duration_days?: number | null;
  postop_complication?: boolean | null;
  clavien_dindo?: ClavienDindo | string | null;
  anastomotic_leak?: boolean | null;
  anastomotic_stricture?: boolean | null;

  // Patoloji (1. ay kontrolünde girilir)
  pt_stage?: PTStage | string | null;
  pathology_isup?: number | null;
  surgical_margin?: SurgicalMargin | string | null;
  psm_locations?: PSMLocation[] | string[] | null;
  extraprostatic_extension?: boolean | null;
  seminal_vesicle_invasion?: boolean | null;
  pn_stage?: PNStage | string | null;
  lymph_nodes_removed?: number | null;
  lymph_node_postop?: string | null; // Eski serbest metin (salt okunur)
  pathology?: string | null; // Eski serbest metin (salt okunur)

  // Takip vizitleri: Kateter
  visit_date_cath?: string | null;
  visit_mode_cath?: VisitMode | string | null;
  pad_cath?: number | null;

  // Takip vizitleri: 3. Ay
  visit_date_3m?: string | null;
  visit_mode_3m?: VisitMode | string | null;
  pad_3m?: number | null;
  iciq_3m?: number | null;
  ipss_3m?: number | null;
  iief_3m?: number | null;
  pde5_3m?: boolean | null;
  psa_3m?: number | null;

  // Takip vizitleri: 6. Ay
  visit_date_6m?: string | null;
  visit_mode_6m?: VisitMode | string | null;
  pad_6m?: number | null;
  iciq_6m?: number | null;
  ipss_6m?: number | null;
  iief_6m?: number | null;
  pde5_6m?: boolean | null;
  psa_6m?: number | null;

  // Takip vizitleri: 12. Ay
  visit_date_12m?: string | null;
  visit_mode_12m?: VisitMode | string | null;
  pad_12m?: number | null;
  iciq_12m?: number | null;
  ipss_12m?: number | null;
  iief_12m?: number | null;
  pde5_12m?: boolean | null;
  psa_12m?: number | null;

  // İlk kuru tarih (0 ped'e geçtiğini bildirdiği tarih)
  first_dry_date?: string | null;

  // Onkolojik takip
  adjuvant_treatment?: AdjuvantTreatment | string | null;
  bcr?: boolean | null;
  bcr_date?: string | null;
  last_followup_date?: string | null;
  postop_psa?: number | null; // Eski alan (salt okunur)

  // Eski serbest metin inkontinans / 1. ay alanları (OTOMATİK TAŞINMAZ, salt okunur)
  ipss_1m?: number | null;
  iief_1m?: number | null;
  incontinence_1m?: string | null;
  incontinence_3m?: string | null;
  incontinence_6m?: string | null;
  incontinence_12m?: string | null;
  eski_incontinence_1m?: string | null;
  eski_incontinence_3m?: string | null;
  eski_incontinence_6m?: string | null;
  eski_incontinence_12m?: string | null;

  created_at?: string;
  updated_at?: string;
}

export function getInitialPatient(): Patient {
  return {
    study_id: "",
    data_period: "Prospektif",
    consent_date: "",
    group_name: "HOOD",
    technique: "HOOD",
    technique_reason: "",
    patient_name: "",
    surgeon: "FK",
    protocol: "",
    phone: "",
    op_date: "",
    op_date_formatted: "",
    included: true,
    exclusion_reason: "",

    age: null,
    height_cm: null,
    weight_kg: null,
    bmi: null,
    asa_score: "",
    comorbidity_dm: false,
    comorbidity_ht: false,
    comorbidity_cad: false,
    comorbidity_other: "",
    comorbidity: "",

    psa_preop: null,
    prostate_volume: null,
    pirads: null,
    mri_lesion_location: "",
    clinical_t_stage: "",
    biopsy_isup: null,
    damico: "",
    preop_continence: true,
    ipss_preop: null,
    iief_preop: null,

    console_time: null,
    blood_loss: null,
    transfusion: 0,
    nerve_sparing: "",
    bladder_neck_sparing: null,
    lnd: 0,
    intraop_complication: false,
    intraop_complication_note: "",
    conversion_to_open: false,

    hospital_stay_days: null,
    catheter_removal_date: "",
    catheter_duration_days: null,
    drain_duration_days: null,
    postop_complication: false,
    clavien_dindo: "Yok",
    anastomotic_leak: false,
    anastomotic_stricture: false,

    pt_stage: "",
    pathology_isup: null,
    surgical_margin: "",
    psm_locations: [],
    extraprostatic_extension: null,
    seminal_vesicle_invasion: null,
    pn_stage: "",
    lymph_nodes_removed: null,
    lymph_node_postop: "",
    pathology: "",

    visit_date_cath: "",
    visit_mode_cath: "Poliklinik",
    pad_cath: null,

    visit_date_3m: "",
    visit_mode_3m: "",
    pad_3m: null,
    iciq_3m: null,
    ipss_3m: null,
    iief_3m: null,
    pde5_3m: null,
    psa_3m: null,

    visit_date_6m: "",
    visit_mode_6m: "",
    pad_6m: null,
    iciq_6m: null,
    ipss_6m: null,
    iief_6m: null,
    pde5_6m: null,
    psa_6m: null,

    visit_date_12m: "",
    visit_mode_12m: "",
    pad_12m: null,
    iciq_12m: null,
    ipss_12m: null,
    iief_12m: null,
    pde5_12m: null,
    psa_12m: null,

    first_dry_date: "",

    adjuvant_treatment: "Yok",
    bcr: false,
    bcr_date: "",
    last_followup_date: "",
    postop_psa: null,

    ipss_1m: null,
    iief_1m: null,
    incontinence_1m: "",
    incontinence_3m: "",
    incontinence_6m: "",
    incontinence_12m: "",
    eski_incontinence_1m: "",
    eski_incontinence_3m: "",
    eski_incontinence_6m: "",
    eski_incontinence_12m: ""
  };
}
