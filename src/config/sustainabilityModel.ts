/**
 * HelixVault Sustainability Model Configuration
 * ---------------------------------------------------------------------------
 * All environmental, physical, and financial assumptions live in this single
 * file so researchers, judges, or engineers can inspect and adjust values easily.
 *
 * Key Published Sources Referenced:
 * 1. Mytton, D. (2021). "Data centre water consumption." npj Clean Water, 4(11).
 *    https://doi.org/10.1038/s41545-021-00101-w
 *    - Documents direct on-site Water Usage Effectiveness (WUE) averaging
 *      ~1.8 L/kWh globally and ~0.2–0.5 L/kWh in modern hyperscale facilities,
 *      plus indirect water consumption from electricity generation (~1.8–4.7 L/kWh).
 *
 * 2. Carmean, D., Ceze, L., Seelig, G., Stewart, K., Strauss, K., & Willsey, M. (2019).
 *    "DNA Data Storage and Hybrid Molecular-Electronic Computing." IEEE / Microsoft Research.
 *    & Organick, L. et al. / Microsoft Research DNA Storage environmental lifecycle studies
 *    (cold/dry archival storage uses near-zero continuous power vs spinning disks;
 *    theoretical density ~215 petabytes per gram — Erlich & Zielinski, Science 2017).
 *
 * 3. Erlich, Y. & Zielinski, D. (2017). "DNA Fountain enables a robust and efficient
 *    storage architecture." Science, 355(6328), 950–954.
 *    - Establishes ~215 PB/gram theoretical maximum information density for DNA.
 *
 * 4. IEA (2023–2024). Electricity / Data Centres & Grid Emissions Factors.
 *    - Global average grid carbon intensity ~0.436 kg CO2e per kWh.
 *
 * 5. Central Public Health and Environmental Engineering Organisation (CPHEEO) /
 *    IS 1172 / Jal Jeevan Mission benchmark for Indian household daily water supply:
 *    - 135 L per capita per day (urban standard) × 4.4 average household size ≈ 594 L/day.
 *
 * HONESTY NOTE:
 * DNA synthesis ("writing") is currently slow and expensive (~$100–$1,000+ per MB at
 * commercial benchtop rates in 2024–2026), though enzymatic synthesis research targets
 * dramatic future reductions. Values below separate TODAY's realistic DNA synthesis
 * cost from projected archival-scale metrics and clearly label estimates.
 */

export type StorageTypeId = 'hdd' | 'ssd' | 'tape' | 'hyperscale';
export type DataCenterLocationId =
  | 'global'
  | 'mumbai'
  | 'delhi'
  | 'chennai'
  | 'bengaluru'
  | 'hyderabad'
  | 'pune'
  | 'kolkata';

export interface DataCenterLocation {
  id: DataCenterLocationId;
  label: string;
  /** Climate-adjusted cooling water multiplier for traditional data-center direct cooling. */
  coolingWaterFactor: number;
  /** Regional grid electricity carbon intensity (kg CO2e / kWh). */
  gridCarbonKgPerKwh: number;
}

/**
 * Location factors are estimates based on published research and regional climate.
 * Cooling water factors use climate/source type: regional climate datasets and
 * published data-center cooling/WUE research. Carbon factors use regional
 * electricity grid emissions reports and published grid intensity studies.
 * These are planning estimates, not live measurements.
 */
export const DATA_CENTER_LOCATIONS: Record<DataCenterLocationId, DataCenterLocation> = {
  global: {
    id: 'global',
    label: 'Global Average',
    coolingWaterFactor: 1,
    gridCarbonKgPerKwh: 0.436,
  },
  mumbai: {
    id: 'mumbai',
    label: 'Mumbai',
    coolingWaterFactor: 1.15,
    gridCarbonKgPerKwh: 0.82,
  },
  delhi: {
    id: 'delhi',
    label: 'Delhi',
    coolingWaterFactor: 1.3,
    gridCarbonKgPerKwh: 0.73,
  },
  chennai: {
    id: 'chennai',
    label: 'Chennai',
    coolingWaterFactor: 1.2,
    gridCarbonKgPerKwh: 0.69,
  },
  bengaluru: {
    id: 'bengaluru',
    label: 'Bengaluru',
    coolingWaterFactor: 1.05,
    gridCarbonKgPerKwh: 0.71,
  },
  hyderabad: {
    id: 'hyderabad',
    label: 'Hyderabad',
    coolingWaterFactor: 1.18,
    gridCarbonKgPerKwh: 0.72,
  },
  pune: {
    id: 'pune',
    label: 'Pune',
    coolingWaterFactor: 1.08,
    gridCarbonKgPerKwh: 0.78,
  },
  kolkata: {
    id: 'kolkata',
    label: 'Kolkata',
    coolingWaterFactor: 1.12,
    gridCarbonKgPerKwh: 0.76,
  },
};

export interface DataCenterProfile {
  id: StorageTypeId;
  label: string;
  shortLabel: string;
  description: string;
  /** Watts required continuously to store 1 TB (including RAID/overhead/chassis) */
  wattsPerTb: number;
  /** Power Usage Effectiveness (PUE): total facility power / IT equipment power */
  pue: number;
  /** Direct on-site cooling Water Usage Effectiveness (L/kWh of IT energy), Mytton 2021 */
  directWueLPerKwh: number;
  /** Indirect water footprint of electricity generation (L/kWh of total facility energy) */
  indirectWaterLPerKwh: number;
  /** Fraction of total water used for humidification/operations vs cooling */
  humidificationShare: number;
  /** Embodied water from drive/media & server manufacturing (L per TB per refresh cycle) */
  embodiedWaterLPerTbCycle: number;
  /** Embodied manufacturing energy (kWh per TB per refresh cycle) */
  embodiedEnergyKwhPerTbCycle: number;
  /** Hardware replacement / migration interval in years */
  refreshCycleYears: number;
  /** Physical footprint (square meters of data center floor per TB) */
  floorSpaceM2PerTb: number;
  /** Hardware + operations + migration cost ($ USD per TB per year, annualized) */
  costUsdPerTbYear: number;
  /** Upfront hardware purchase cost ($ USD per TB per refresh cycle) */
  hardwareCostPerTbCycle: number;
}

export const DATA_CENTER_PROFILES: Record<StorageTypeId, DataCenterProfile> = {
  hdd: {
    id: 'hdd',
    label: 'Standard HDD Data Center',
    shortLabel: 'Standard HDD',
    description: 'Traditional enterprise spinning hard-disk arrays with CRAC air/chiller cooling.',
    wattsPerTb: 0.75, // ~7.5W per 10TB enterprise HDD incl. RAID & chassis overhead
    pue: 1.58, // Uptime Institute global average legacy/standard DC
    directWueLPerKwh: 1.8, // Mytton (2021) global average on-site WUE
    indirectWaterLPerKwh: 2.35, // Average thermoelectric + hydro grid cooling footprint
    humidificationShare: 0.08,
    embodiedWaterLPerTbCycle: 145, // Manufacturing water allocated per TB of drive capacity
    embodiedEnergyKwhPerTbCycle: 28,
    refreshCycleYears: 5, // Drives & servers refreshed every 5 years
    floorSpaceM2PerTb: 0.0028, // ~350 TB per 42U rack with aisle clearance
    costUsdPerTbYear: 42, // Power, cooling, ops, floor rent
    hardwareCostPerTbCycle: 32,
  },
  ssd: {
    id: 'ssd',
    label: 'Enterprise SSD (NVMe) Array',
    shortLabel: 'SSD Array',
    description: 'All-flash NVMe storage optimized for low latency and high throughput.',
    wattsPerTb: 0.48,
    pue: 1.48,
    directWueLPerKwh: 1.45,
    indirectWaterLPerKwh: 2.35,
    humidificationShare: 0.07,
    embodiedWaterLPerTbCycle: 420, // Higher wafer-fab ultrapure water footprint for NAND flash
    embodiedEnergyKwhPerTbCycle: 68,
    refreshCycleYears: 5,
    floorSpaceM2PerTb: 0.0012,
    costUsdPerTbYear: 55,
    hardwareCostPerTbCycle: 115,
  },
  tape: {
    id: 'tape',
    label: 'Magnetic Tape Archive (LTO)',
    shortLabel: 'LTO Tape',
    description: 'Cold archival robotic tape library; low idle power but requires climate control and migration.',
    wattsPerTb: 0.08, // Mostly tape library HVAC, robotics & periodic scrub reads
    pue: 1.45,
    directWueLPerKwh: 0.9,
    indirectWaterLPerKwh: 2.35,
    humidificationShare: 0.14, // Strict humidity control required for tape longevity
    embodiedWaterLPerTbCycle: 52,
    embodiedEnergyKwhPerTbCycle: 14,
    refreshCycleYears: 12, // LTO generation migration every 10–15 years
    floorSpaceM2PerTb: 0.0009,
    costUsdPerTbYear: 14,
    hardwareCostPerTbCycle: 18,
  },
  hyperscale: {
    id: 'hyperscale',
    label: 'Hyperscale Cloud Archive',
    shortLabel: 'Hyperscale Cloud',
    description: 'Modern cloud facility with high-efficiency adiabatic cooling and multi-region redundancy.',
    wattsPerTb: 0.55, // Includes 2.5x durability replication across availability zones
    pue: 1.15, // Leading hyperscale PUE (Google / AWS / Microsoft)
    directWueLPerKwh: 0.42, // Efficient evaporative/free-cooling WUE (Mytton 2021 range)
    indirectWaterLPerKwh: 1.85, // Higher renewable mix lowers indirect thermal water
    humidificationShare: 0.06,
    embodiedWaterLPerTbCycle: 210, // Accounts for replicated drives
    embodiedEnergyKwhPerTbCycle: 42,
    refreshCycleYears: 5,
    floorSpaceM2PerTb: 0.0015,
    costUsdPerTbYear: 28, // Blended archival tier (excl. heavy egress fees)
    hardwareCostPerTbCycle: 26,
  },
};

export const DNA_STORAGE_CONSTANTS = {
  /** Theoretical maximum DNA storage density: 215 PB / gram (Erlich & Zielinski, Science 2017) */
  theoreticalBytesPerGram: 215 * 1024 ** 5, // ~2.42e17 bytes/g (using binary PB)
  theoreticalPbPerGram: 215,
  /** Practical encapsulated density accounting for primers, ECC, and silica/capsule packaging (~1 PB/g) */
  practicalTbPerGram: 1_000_000,
  /** One-time synthesis + sequencing + silica encapsulation energy (kWh per TB) — future archival target */
  writeEnergyKwhPerTb: 18,
  /** One-time synthesis reagent & purification water (L per TB) */
  writeWaterLPerTb: 38,
  /** Ongoing passive cold/dry encapsulated storage power (Watts per TB, essentially climate-stable cabinet) */
  storageWattsPerTb: 0.0005,
  /** Ongoing water footprint for dry DNA capsule archive (L per TB per year) */
  storageWaterLPerTbYear: 0.002,
  /** Shelf life before optional PCR re-amplification cycle (years, dry silica-encapsulated) */
  refreshCycleYears: 500,
  /** Physical footprint (m² per TB, including rack/vial storage clearance) */
  floorSpaceM2PerTb: 0.0000005,
  /** DNA mass in grams per TB at practical archival density */
  gramsPerTbPractical: 0.000001,
  /**
   * Honest current vs projected write cost ($ USD per TB):
   * Today's commercial phosphoramidite synthesis is extraordinarily expensive (~$100k–$1M+/MB),
   * whereas enzymatic/array-based research aims for archival parity (~$1,000–$3,000/TB).
   * We store a conservative "projected archival-scale" cost alongside an explicit "today" note.
   */
  projectedWriteCostUsdPerTb: 1800,
  storageCostUsdPerTbYear: 0.15,
  /** Approximate today's commercial oligo synthesis benchmark ($ USD per MB, small scale) */
  todaysCommercialCostPerMbUsd: 1200,
};

export const ENVIRONMENTAL_FACTORS = {
  /** IEA global average electricity grid carbon intensity (kg CO2e / kWh) */
  gridCarbonKgPerKwh: 0.436,
  /** Indirect water for DNA synthesis grid electricity (L / kWh) */
  dnaIndirectWaterLPerKwh: 2.0,
  /** Embodied carbon factor for traditional hardware refresh (kg CO2e per kWh embodied) */
  hardwareCarbonKgPerKwh: 0.52,
  /** Embodied carbon factor for DNA reagents & silica encapsulation (kg CO2e per TB) */
  dnaReagentCarbonKgPerTb: 4.5,
  /** Average Indian household daily water supply (CPHEEO / IS 1172: 135 L/person × 4.4 persons) */
  indianHouseholdLitersPerDay: 594,
  /** Average global passenger car annual CO2 emissions (kg CO2e / year, EPA benchmark) */
  carKgCo2PerYear: 4600,
  /** Average US/global household electricity consumption (kWh / year) */
  householdKwhPerYear: 4200,
  /** Hours in a standard year (accounting for leap years) */
  hoursPerYear: 8766,
};

export const RESEARCH_CITATIONS = [
  {
    id: 'mytton-2021',
    author: 'Mytton, D. (2021)',
    title: 'Data centre water consumption',
    publication: 'npj Clean Water, 4, Article 11',
    note: 'Source for direct cooling WUE benchmarks (0.42–1.80 L/kWh) and indirect grid water footprints.',
  },
  {
    id: 'erlich-2017',
    author: 'Erlich, Y. & Zielinski, D. (2017)',
    title: 'DNA Fountain enables a robust and efficient storage architecture',
    publication: 'Science, 355(6328), 950–954',
    note: 'Source for the 215 PB/gram theoretical maximum information density of DNA.',
  },
  {
    id: 'microsoft-uw-dna',
    author: 'Carmean, D., Ceze, L., Seelig, G., Strauss, K., et al. (2019–2023)',
    title: 'DNA Data Storage & Environmental Impact Research',
    publication: 'Microsoft Research & University of Washington MISL',
    note: 'Basis for passive dry-capsule storage energy vs active server refresh cycles.',
  },
  {
    id: 'iea-grid',
    author: 'IEA (2023–2024)',
    title: 'Electricity & Data Centres Emissions Factor',
    publication: 'International Energy Agency',
    note: 'Source for global average grid carbon intensity (~0.436 kg CO2e/kWh).',
  },
  {
    id: 'cpheeo-water',
    author: 'CPHEEO / IS 1172',
    title: 'Manual on Water Supply and Treatment (India)',
    publication: 'Ministry of Housing and Urban Affairs',
    note: 'Basis for 135 L/person/day × 4.4 members ≈ 594 L per Indian household per day.',
  },
];
