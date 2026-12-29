/**
 * Executive PDF Report Generator using jsPDF + jspdf-autotable.
 * Renders crisp vector typography, tables, and visual comparison bars
 * directly in the browser without relying on html2canvas (which fails on
 * modern Tailwind v4 oklch() colors).
 */

import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import {
  DATA_CENTER_LOCATIONS,
  DATA_CENTER_PROFILES,
  RESEARCH_CITATIONS,
} from '../config/sustainabilityModel';
import {
  SustainabilityComparison,
  SustainabilityInputs,
  formatCompactNumber,
  formatCurrency,
} from './sustainabilityCalc';

export function exportSustainabilityPdf(
  inputs: SustainabilityInputs,
  result: SustainabilityComparison
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const profile = DATA_CENTER_PROFILES[inputs.storageType];
  const location = DATA_CENTER_LOCATIONS[inputs.location];
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header band
  doc.setFillColor(6, 13, 24);
  doc.rect(0, 0, pageWidth, 42, 'F');
  doc.setDrawColor(34, 211, 238);
  doc.setLineWidth(0.6);
  doc.line(14, 34, pageWidth - 14, 34);

  doc.setTextColor(34, 211, 238);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('HELIXVAULT', 14, 15);

  doc.setTextColor(255, 255, 255);
  doc.setFontSize(20);
  doc.text('DNA Storage Sustainability Report', 14, 26);

  doc.setTextColor(148, 163, 184);
  doc.setFontSize(9);
  doc.setFont('helvetica', 'normal');
  const dateStr = new Date().toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  doc.text(
    `Generated ${dateStr}  |  ${inputs.amount} ${inputs.unit}  |  ${inputs.years} Years  |  ${location.label}  |  vs. ${profile.label}`,
    14,
    39
  );

  // Executive KPI Summary boxes
  let y = 52;
  const kpis = [
    {
      label: 'WATER SAVED',
      value: `${formatCompactNumber(result.waterSavedLiters)} L`,
      sub: `${result.waterReductionPercent.toFixed(1)}% reduction`,
      color: [34, 211, 238] as [number, number, number],
    },
    {
      label: 'ENERGY SAVED',
      value: `${formatCompactNumber(result.energySavedKwh)} kWh`,
      sub: `${result.energyReductionPercent.toFixed(1)}% reduction`,
      color: [16, 185, 129] as [number, number, number],
    },
    {
      label: 'CARBON AVOIDED',
      value: `${formatCompactNumber(result.carbonSavedKg)} kg`,
      sub: `CO2e (${result.carbonReductionPercent.toFixed(1)}% lower)`,
      color: [245, 158, 11] as [number, number, number],
    },
  ];

  const boxW = (pageWidth - 28 - 8) / 3;
  kpis.forEach((kpi, idx) => {
    const x = 14 + idx * (boxW + 4);
    doc.setFillColor(241, 245, 249);
    doc.roundedRect(x, y, boxW, 24, 2, 2, 'F');
    doc.setTextColor(kpi.color[0] * 0.55, kpi.color[1] * 0.55, kpi.color[2] * 0.55);
    doc.setFontSize(7.5);
    doc.setFont('helvetica', 'bold');
    doc.text(kpi.label, x + 4, y + 6.5);
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(14);
    doc.text(kpi.value, x + 4, y + 14.5);
    doc.setTextColor(71, 85, 105);
    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.text(kpi.sub, x + 4, y + 20.5);
  });

  y += 32;

  // Real-world equivalence banner
  doc.setFillColor(236, 253, 245);
  doc.roundedRect(14, y, pageWidth - 28, 18, 2, 2, 'F');
  doc.setTextColor(6, 95, 70);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'bold');
  doc.text('Real-World Equivalence', 18, y + 7);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    `The water saved could supply ~${formatCompactNumber(result.indianHouseholdsOneDay, 0)} Indian households for one day (594 L/household/day, IS 1172),`,
    18,
    y + 12.5
  );
  doc.text(
    `and the carbon avoided equals taking ~${formatCompactNumber(result.carsOffRoadOneYear, 1)} passenger cars off the road for a full year.`,
    18,
    y + 16.5
  );

  y += 26;

  // Side-by-side comparison table
  doc.setTextColor(15, 23, 42);
  doc.setFontSize(12);
  doc.setFont('helvetica', 'bold');
  doc.text('Traditional Storage vs. DNA Archive Comparison', 14, y);
  y += 4;

  autoTable(doc, {
    startY: y,
    head: [['Metric', `${profile.shortLabel} · ${location.label}`, 'DNA Storage (Archive)', 'Difference / Savings']],
    body: [
      [
        'Water Use (Liters)',
        formatCompactNumber(result.traditional.waterLiters),
        formatCompactNumber(result.dna.waterLiters),
        `${result.waterReductionPercent.toFixed(1)}% saved`,
      ],
      [
        'Electricity (kWh)',
        formatCompactNumber(result.traditional.energyKwh),
        formatCompactNumber(result.dna.energyKwh),
        `${result.energyReductionPercent.toFixed(1)}% saved`,
      ],
      [
        'Carbon Emissions (kg CO2e)',
        formatCompactNumber(result.traditional.carbonKg),
        formatCompactNumber(result.dna.carbonKg),
        `${result.carbonReductionPercent.toFixed(1)}% avoided`,
      ],
      [
        'Physical Footprint (m²)',
        result.traditional.spaceM2 < 0.01
          ? result.traditional.spaceM2.toExponential(2)
          : result.traditional.spaceM2.toFixed(3),
        result.dna.spaceM2.toExponential(2),
        'Orders of magnitude denser',
      ],
      [
        'Refresh / Migration Cycles',
        `${result.traditional.refreshCycles}× (every ${profile.refreshCycleYears} yrs)`,
        `${result.dna.refreshCycles}× (every 500 yrs)`,
        `${Math.max(0, result.traditional.refreshCycles - result.dna.refreshCycles)} fewer migrations`,
      ],
      [
        'Estimated Archival Cost*',
        formatCurrency(result.traditional.costUsd),
        formatCurrency(result.dna.costUsd),
        'Projected archival parity*',
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [8, 16, 28], textColor: [226, 232, 240], fontSize: 9 },
    bodyStyles: { fontSize: 8.5, textColor: [30, 41, 59] },
    margin: { left: 14, right: 14 },
  });

  const afterTableY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 60;
  y = afterTableY + 10;

  // Water breakdown table
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(15, 23, 42);
  doc.text(`Where Traditional Data Center Water Goes · ${location.label}`, 14, y);
  y += 4;

  const totalWater = result.traditional.waterLiters || 1;
  autoTable(doc, {
    startY: y,
    head: [['Category', 'Estimated Liters', 'Share']],
    body: result.waterBreakdown.map((item) => [
      item.name,
      `${formatCompactNumber(item.liters)} L`,
      `${((item.liters / totalWater) * 100).toFixed(1)}%`,
    ]),
    theme: 'striped',
    headStyles: { fillColor: [17, 30, 51], fontSize: 8.5 },
    bodyStyles: { fontSize: 8.5 },
    margin: { left: 14, right: 14 },
  });

  const afterWaterY = (doc as jsPDF & { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y + 40;
  y = afterWaterY + 10;

  // Visual bar comparison (vector shapes)
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text('Relative Environmental Footprint (Normalized to Traditional = 100%)', 14, y);
  y += 7;

  const barMaxW = pageWidth - 78;
  const rows = [
    { label: 'Water', trad: result.traditional.waterLiters, dna: result.dna.waterLiters, color: [34, 211, 238] },
    { label: 'Energy', trad: result.traditional.energyKwh, dna: result.dna.energyKwh, color: [16, 185, 129] },
    { label: 'Carbon', trad: result.traditional.carbonKg, dna: result.dna.carbonKg, color: [245, 158, 11] },
  ];

  rows.forEach((row) => {
    const ratio = row.trad > 0 ? Math.max(0.01, Math.min(1, row.dna / row.trad)) : 0.01;
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text(row.label, 14, y + 4);

    // Traditional bar (full 100%)
    doc.setFillColor(100, 116, 139);
    doc.rect(36, y, barMaxW, 4, 'F');
    doc.setFontSize(7);
    doc.setTextColor(71, 85, 105);
    doc.text(`${profile.shortLabel} · ${location.label}: 100%`, 36 + barMaxW + 2, y + 3.2);

    // DNA bar
    doc.setFillColor(row.color[0], row.color[1], row.color[2]);
    doc.rect(36, y + 5.2, Math.max(2, barMaxW * ratio), 4, 'F');
    doc.setTextColor(15, 23, 42);
    doc.text(`DNA: ${(ratio * 100).toFixed(2)}%`, 36 + barMaxW + 2, y + 8.4);

    y += 14;
  });

  y += 4;
  // Honest Caveat Box
  doc.setFillColor(255, 251, 235);
  doc.setDrawColor(245, 158, 11);
  doc.setLineWidth(0.3);
  doc.roundedRect(14, y, pageWidth - 28, 18, 2, 2, 'FD');
  doc.setTextColor(146, 64, 14);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Honesty & Methodology Note', 18, y + 5.5);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  const noteText =
    `*Estimates are modeled from published research. DNA writing (synthesis) today is slow and very expensive ` +
    `(approx. ${formatCurrency(result.dnaTodaysCommercialCostUsd)} at current commercial benchtop oligo pricing for ${inputs.amount} ${inputs.unit}). ` +
    `The archival DNA cost column uses future enzymatic/array target costs (~$1,800/TB) to illustrate long-term viability.`;
  doc.text(doc.splitTextToSize(noteText, pageWidth - 36), 18, y + 10);

  y += 25;
  // Citations
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8.5);
  doc.setFont('helvetica', 'bold');
  doc.text('Sources & Assumptions', 14, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  RESEARCH_CITATIONS.forEach((cit) => {
    const line = `${cit.author} — ${cit.title}. ${cit.publication}.`;
    doc.text(line, 14, y);
    y += 4;
  });

  const fileName = `HelixVault_Sustainability_${inputs.amount}${inputs.unit}_${inputs.years}yr.pdf`;
  doc.save(fileName);
}
