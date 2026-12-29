/**
 * Sustainability Calculation Engine
 * ---------------------------------------------------------------------------
 * Converts user inputs (data volume, storage duration, data center profile)
 * into transparent, research-backed comparisons across:
 *   - Water consumption (liters)
 *   - Electricity consumption (kWh)
 *   - Carbon emissions (kg CO2e)
 *   - Physical space (square meters)
 *   - Estimated cost (USD)
 *   - Cumulative yearly timeline arrays (showing hardware refresh steps!)
 */

import {
  DATA_CENTER_LOCATIONS,
  DATA_CENTER_PROFILES,
  DNA_STORAGE_CONSTANTS,
  DataCenterLocationId,
  ENVIRONMENTAL_FACTORS,
  StorageTypeId,
} from '../config/sustainabilityModel';

export type DataUnit = 'MB' | 'GB' | 'TB' | 'PB';

export interface SustainabilityInputs {
  amount: number;
  unit: DataUnit;
  years: number;
  storageType: StorageTypeId;
  location: DataCenterLocationId;
}

export interface StorageTotals {
  waterLiters: number;
  energyKwh: number;
  carbonKg: number;
  spaceM2: number;
  costUsd: number;
  refreshCycles: number;
  dnaMassGrams: number;
}

export interface WaterBreakdownSlice {
  name: string;
  liters: number;
  color: string;
}

export interface YearlyPoint {
  year: number;
  tradWaterL: number;
  dnaWaterL: number;
  tradEnergyKwh: number;
  dnaEnergyKwh: number;
  tradCarbonKg: number;
  dnaCarbonKg: number;
}

export interface SustainabilityComparison {
  tbEquivalent: number;
  mbEquivalent: number;
  traditional: StorageTotals;
  dna: StorageTotals;
  waterSavedLiters: number;
  energySavedKwh: number;
  carbonSavedKg: number;
  waterReductionPercent: number;
  energyReductionPercent: number;
  carbonReductionPercent: number;
  indianHouseholdsOneDay: number;
  carsOffRoadOneYear: number;
  homesPoweredOneYear: number;
  dnaTodaysCommercialCostUsd: number;
  waterBreakdown: WaterBreakdownSlice[];
  yearlySeries: YearlyPoint[];
}

export function convertToTb(amount: number, unit: DataUnit): number {
  const safe = Math.max(0.001, Number.isFinite(amount) ? amount : 1);
  switch (unit) {
    case 'MB':
      return safe / (1024 * 1024);
    case 'GB':
      return safe / 1024;
    case 'TB':
      return safe;
    case 'PB':
      return safe * 1024;
  }
}

export function computeSustainability(inputs: SustainabilityInputs): SustainabilityComparison {
  const profile = DATA_CENTER_PROFILES[inputs.storageType];
  const location = DATA_CENTER_LOCATIONS[inputs.location];
  const tb = convertToTb(inputs.amount, inputs.unit);
  const mb = tb * 1024 * 1024;
  const years = Math.max(1, Math.min(1000, Math.round(inputs.years)));

  // ---- Traditional Data Center Calculations ----
  const refreshCycles = Math.max(1, Math.ceil(years / profile.refreshCycleYears));
  const annualItKwh = (tb * profile.wattsPerTb * ENVIRONMENTAL_FACTORS.hoursPerYear) / 1000;
  const annualFacilityKwh = annualItKwh * profile.pue;
  const totalOperationalKwh = annualFacilityKwh * years;
  const totalEmbodiedKwh = tb * profile.embodiedEnergyKwhPerTbCycle * refreshCycles;
  const tradEnergyKwh = totalOperationalKwh + totalEmbodiedKwh;

  // Water split based on Mytton (2021)
  const totalDirectWaterL =
    annualItKwh * profile.directWueLPerKwh * location.coolingWaterFactor * years;
  const humidificationWaterL = totalDirectWaterL * profile.humidificationShare;
  const evaporativeCoolingWaterL = totalDirectWaterL - humidificationWaterL;
  const indirectGridWaterL = totalOperationalKwh * profile.indirectWaterLPerKwh;
  const manufacturingWaterL = tb * profile.embodiedWaterLPerTbCycle * refreshCycles;
  const tradWaterL = totalDirectWaterL + indirectGridWaterL + manufacturingWaterL;

  const tradCarbonKg =
    totalOperationalKwh * location.gridCarbonKgPerKwh +
    totalEmbodiedKwh * ENVIRONMENTAL_FACTORS.hardwareCarbonKgPerKwh;

  const tradSpaceM2 = tb * profile.floorSpaceM2PerTb;
  const tradCostUsd =
    tb * profile.costUsdPerTbYear * years + tb * profile.hardwareCostPerTbCycle * refreshCycles;

  // ---- DNA Storage Calculations ----
  const dnaRefreshCycles = Math.max(1, Math.ceil(years / DNA_STORAGE_CONSTANTS.refreshCycleYears));
  const dnaWriteKwh = tb * DNA_STORAGE_CONSTANTS.writeEnergyKwhPerTb * dnaRefreshCycles;
  const dnaAnnualStorageKwh =
    (tb * DNA_STORAGE_CONSTANTS.storageWattsPerTb * ENVIRONMENTAL_FACTORS.hoursPerYear) / 1000;
  const dnaEnergyKwh = dnaWriteKwh + dnaAnnualStorageKwh * years;

  const dnaWriteWaterL = tb * DNA_STORAGE_CONSTANTS.writeWaterLPerTb * dnaRefreshCycles;
  const dnaStorageWaterL = tb * DNA_STORAGE_CONSTANTS.storageWaterLPerTbYear * years;
  const dnaIndirectWaterL = dnaEnergyKwh * ENVIRONMENTAL_FACTORS.dnaIndirectWaterLPerKwh;
  const dnaWaterL = dnaWriteWaterL + dnaStorageWaterL + dnaIndirectWaterL;

  const dnaCarbonKg =
    dnaEnergyKwh * ENVIRONMENTAL_FACTORS.gridCarbonKgPerKwh +
    tb * ENVIRONMENTAL_FACTORS.dnaReagentCarbonKgPerTb * dnaRefreshCycles;

  const dnaSpaceM2 = tb * DNA_STORAGE_CONSTANTS.floorSpaceM2PerTb;
  const dnaMassGrams = tb * DNA_STORAGE_CONSTANTS.gramsPerTbPractical;

  // Projected archival-scale DNA cost vs today's realistic benchtop synthesis cost
  const dnaProjectedCostUsd =
    tb * DNA_STORAGE_CONSTANTS.projectedWriteCostUsdPerTb * dnaRefreshCycles +
    tb * DNA_STORAGE_CONSTANTS.storageCostUsdPerTbYear * years;
  const dnaTodaysCommercialCostUsd = mb * DNA_STORAGE_CONSTANTS.todaysCommercialCostPerMbUsd;

  // ---- Savings & Real-world Equivalents ----
  const waterSavedLiters = tradWaterL - dnaWaterL;
  const energySavedKwh = tradEnergyKwh - dnaEnergyKwh;
  const carbonSavedKg = tradCarbonKg - dnaCarbonKg;

  const waterReductionPercent = tradWaterL > 0 ? (waterSavedLiters / tradWaterL) * 100 : 0;
  const energyReductionPercent = tradEnergyKwh > 0 ? (energySavedKwh / tradEnergyKwh) * 100 : 0;
  const carbonReductionPercent = tradCarbonKg > 0 ? (carbonSavedKg / tradCarbonKg) * 100 : 0;

  const indianHouseholdsOneDay = Math.max(
    0,
    waterSavedLiters / ENVIRONMENTAL_FACTORS.indianHouseholdLitersPerDay
  );
  const carsOffRoadOneYear = Math.max(0, carbonSavedKg / ENVIRONMENTAL_FACTORS.carKgCo2PerYear);
  const homesPoweredOneYear = Math.max(0, energySavedKwh / ENVIRONMENTAL_FACTORS.householdKwhPerYear);

  // ---- Cumulative Yearly Timeline (max ~40 points for crisp smooth/stepped Recharts) ----
  const yearlySeries: YearlyPoint[] = [];
  const sampleYears = new Set<number>([0, years]);
  const step = Math.max(1, Math.ceil(years / 28));
  for (let y = step; y < years; y += step) {
    sampleYears.add(y);
  }
  // Ensure hardware refresh milestones appear cleanly
  for (let c = 1; c * profile.refreshCycleYears < years && sampleYears.size < 45; c++) {
    sampleYears.add(c * profile.refreshCycleYears);
  }

  const sortedYears = Array.from(sampleYears).sort((a, b) => a - b);
  for (const y of sortedYears) {
    const cyclesAtY = y === 0 ? 1 : Math.ceil(y / profile.refreshCycleYears);
    const dnaCyclesAtY = y === 0 ? 1 : Math.ceil(y / DNA_STORAGE_CONSTANTS.refreshCycleYears);

    const tOpKwh = annualFacilityKwh * y;
    const tEmbKwh = tb * profile.embodiedEnergyKwhPerTbCycle * cyclesAtY;
    const tWater =
      annualItKwh * profile.directWueLPerKwh * location.coolingWaterFactor * y +
      tOpKwh * profile.indirectWaterLPerKwh +
      tb * profile.embodiedWaterLPerTbCycle * cyclesAtY;
    const tEnergy = tOpKwh + tEmbKwh;
    const tCarbon =
      tOpKwh * location.gridCarbonKgPerKwh +
      tEmbKwh * ENVIRONMENTAL_FACTORS.hardwareCarbonKgPerKwh;

    const dEnergy =
      tb * DNA_STORAGE_CONSTANTS.writeEnergyKwhPerTb * dnaCyclesAtY + dnaAnnualStorageKwh * y;
    const dWater =
      tb * DNA_STORAGE_CONSTANTS.writeWaterLPerTb * dnaCyclesAtY +
      tb * DNA_STORAGE_CONSTANTS.storageWaterLPerTbYear * y +
      dEnergy * ENVIRONMENTAL_FACTORS.dnaIndirectWaterLPerKwh;
    const dCarbon =
      dEnergy * ENVIRONMENTAL_FACTORS.gridCarbonKgPerKwh +
      tb * ENVIRONMENTAL_FACTORS.dnaReagentCarbonKgPerTb * dnaCyclesAtY;

    yearlySeries.push({
      year: y,
      tradWaterL: tWater,
      dnaWaterL: dWater,
      tradEnergyKwh: tEnergy,
      dnaEnergyKwh: dEnergy,
      tradCarbonKg: tCarbon,
      dnaCarbonKg: dCarbon,
    });
  }

  const waterBreakdown: WaterBreakdownSlice[] = [
    { name: 'On-Site Cooling', liters: evaporativeCoolingWaterL, color: '#22d3ee' },
    { name: 'Grid Electricity Water', liters: indirectGridWaterL, color: '#10b981' },
    { name: 'Drive Manufacturing', liters: manufacturingWaterL, color: '#f59e0b' },
    { name: 'Humidification & Ops', liters: humidificationWaterL, color: '#6366f1' },
  ];

  return {
    tbEquivalent: tb,
    mbEquivalent: mb,
    traditional: {
      waterLiters: tradWaterL,
      energyKwh: tradEnergyKwh,
      carbonKg: tradCarbonKg,
      spaceM2: tradSpaceM2,
      costUsd: tradCostUsd,
      refreshCycles,
      dnaMassGrams: 0,
    },
    dna: {
      waterLiters: dnaWaterL,
      energyKwh: dnaEnergyKwh,
      carbonKg: dnaCarbonKg,
      spaceM2: dnaSpaceM2,
      costUsd: dnaProjectedCostUsd,
      refreshCycles: dnaRefreshCycles,
      dnaMassGrams,
    },
    waterSavedLiters,
    energySavedKwh,
    carbonSavedKg,
    waterReductionPercent,
    energyReductionPercent,
    carbonReductionPercent,
    indianHouseholdsOneDay,
    carsOffRoadOneYear,
    homesPoweredOneYear,
    dnaTodaysCommercialCostUsd,
    waterBreakdown,
    yearlySeries,
  };
}

export function formatCompactNumber(val: number, decimals = 1): string {
  const abs = Math.abs(val);
  if (abs >= 1e12) return `${(val / 1e12).toFixed(decimals)}T`;
  if (abs >= 1e9) return `${(val / 1e9).toFixed(decimals)}B`;
  if (abs >= 1e6) return `${(val / 1e6).toFixed(decimals)}M`;
  if (abs >= 1e3) return `${(val / 1e3).toFixed(decimals)}K`;
  if (abs >= 10) return val.toFixed(0);
  if (abs >= 1) return val.toFixed(decimals);
  if (abs === 0) return '0';
  return val.toExponential(2);
}

export function formatCurrency(usd: number): string {
  const abs = Math.abs(usd);
  if (abs >= 1e12) return `$${(usd / 1e12).toFixed(2)}T`;
  if (abs >= 1e9) return `$${(usd / 1e9).toFixed(2)}B`;
  if (abs >= 1e6) return `$${(usd / 1e6).toFixed(2)}M`;
  if (abs >= 1e3) return `$${(usd / 1e3).toFixed(1)}K`;
  return `$${usd.toFixed(2)}`;
}
